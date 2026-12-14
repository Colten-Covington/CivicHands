import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";

export function digest(id: string, email: string, code: string) {
  return createHash("sha256")
    .update(JSON.stringify([id, email, code]))
    .digest("hex");
}

const scope = "https://www.googleapis.com/auth/gmail.send";
const config = z.object({
  VERCEL: z.literal("1"),
  VERCEL_ENV: z.literal("preview"),
  VERCEL_GIT_COMMIT_REF: z.literal("codex/verification-send-pilot"),
  CIVIC_PREVIEW_DATABASE_URL: z.string().min(1),
  CIVIC_GMAIL_PILOT: z.literal("owner-only"),
  CIVIC_GMAIL_OWNER_ID: z.uuid(),
  CIVIC_GMAIL_OWNER_EMAIL: z.email().regex(/^[a-z0-9.]+@gmail\.com$/),
  CIVIC_GMAIL_IP_SECRET: z.string().min(32),
  CIVIC_GMAIL_CLIENT_ID: z.string().min(1),
  CIVIC_GMAIL_CLIENT_SECRET: z.string().min(1),
  CIVIC_GMAIL_REFRESH_TOKEN: z.string().min(1),
});
type Config = z.infer<typeof config>;
type Outcome = "manual" | "sent" | "uncertain";

async function send(settings: Config, code: string): Promise<Outcome> {
  let attempted = false;
  try {
    const auth = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      body: new URLSearchParams({
        client_id: settings.CIVIC_GMAIL_CLIENT_ID,
        client_secret: settings.CIVIC_GMAIL_CLIENT_SECRET,
        refresh_token: settings.CIVIC_GMAIL_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    });
    if (!auth.ok) return "manual";
    const token = await auth.json();
    if (
      token.scope !== scope ||
      token.token_type !== "Bearer" ||
      typeof token.access_token !== "string" ||
      !token.access_token
    )
      return "manual";

    const body = `Your CivicHands verification code is ${code}. It expires in 30 minutes. If you didn’t request it, ignore this email.`;
    const owner = settings.CIVIC_GMAIL_OWNER_EMAIL;
    const message = [
      `From: ${owner}`,
      `To: ${owner}`,
      "Subject: CivicHands verification code",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(body)
        .toString("base64")
        .match(/.{1,76}/g)!
        .join("\r\n"),
    ].join("\r\n");
    attempted = true;
    const result = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: {
          Authorization: `Bearer ${token.access_token}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify({
          raw: Buffer.from(message).toString("base64url"),
        }),
      },
    );
    if (result.ok) return "sent";
    // Only an explicit refusal is safe to hand back to the manual queue.
    return [400, 401, 403, 404, 429].includes(result.status)
      ? "manual"
      : "uncertain";
  } catch {
    return attempted ? "uncertain" : "manual";
  }
}

// Called only after a signed-in request or successful application has committed.
// There is intentionally no caller-supplied address, message, or retry loop.
export async function deliverVerification(userId: string): Promise<Outcome> {
  let reserved = false;
  try {
    const parsed = config.safeParse(process.env);
    if (
      !parsed.success ||
      userId !== parsed.data.CIVIC_GMAIL_OWNER_ID ||
      parsed.data.CIVIC_PREVIEW_DATABASE_URL === process.env.DATABASE_URL
    )
      return "manual";
    const settings = parsed.data;
    const ip = (await headers()).get("x-vercel-forwarded-for")?.trim();
    if (!ip || !isIP(ip)) return "manual";
    const ipKey = createHmac("sha256", settings.CIVIC_GMAIL_IP_SECRET)
      .update(ip)
      .digest("hex");
    const owner = settings.CIVIC_GMAIL_OWNER_EMAIL;
    const code = randomBytes(8).toString("hex").toUpperCase();
    const hash = digest(userId, owner, code);
    const db = getDb();
    // Neon batch is one READ COMMITTED transaction. Take the quota lock in
    // its own statement so the next snapshot sees the previous reservation.
    const [, , result] = await db.batch([
      db.execute(sql`select pg_advisory_xact_lock(642783, 1)`),
      db.execute(
        sql`delete from verification_dispatches where created_at < now() - interval '24 hours'`,
      ),
      db.execute(sql`
        with issued as (
          update users set verification_digest = ${hash}, verification_attempts = 0,
            verification_issued_at = now(), verification_delivery = 'uncertain'
          where id = ${userId} and email = ${owner} and email_verified_at is null
            and verification_requested_at is not null and suspended_at is null and not must_change_password
            and (verification_issued_at is null or (
              verification_requested_at > verification_issued_at
              and verification_issued_at < now() - interval '5 minutes'
              and (verification_delivery is distinct from 'uncertain'
                or verification_issued_at <= now() - interval '30 minutes')))
            and (select count(*) < 10
              and count(*) filter (where user_id = ${userId} and created_at > now() - interval '1 hour') < 3
              and count(*) filter (where ip_key = ${ipKey} and created_at > now() - interval '1 hour') < 6
              and count(*) filter (where user_id = ${userId} and created_at > now() - interval '5 minutes') = 0
              from verification_dispatches)
          returning id
        )
        insert into verification_dispatches (user_id, ip_key)
        select id, ${ipKey} from issued returning id
      `),
    ]);
    if (!result.rows.length) return "manual";
    reserved = true;
    const outcome = await send(settings, code);
    // Unknown delivery (including a crash) leaves the same code valid. A late
    // response must never alter a newer code or undo a successful verification.
    if (outcome !== "uncertain") {
      const change =
        outcome === "sent"
          ? sql`verification_delivery = 'sent'`
          : sql`verification_delivery = null, verification_digest = null, verification_issued_at = null`;
      await db.execute(sql`update users set ${change}
        where id = ${userId} and verification_digest = ${hash} and email_verified_at is null`);
    }
    return outcome;
  } catch {
    // Never log provider errors, query parameters or secrets. An application
    // already committed successfully even if its optional delivery fails.
    return reserved ? "uncertain" : "manual";
  }
}
