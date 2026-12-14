// Imported only in an isolated local test process, never by the app.
import { createHash, createHmac } from "node:crypto";
import { db } from "./pilot-db.mjs";

if (!process.send || process.env.CIVIC_SYNTHETIC !== "1")
  throw new Error("Missing test harness");
const owner = "civicfixture000000@gmail.com";
const ipSecret = "fake-only-no-live-service-for-this-test";
const scope = "https://www.googleapis.com/auth/gmail.send";
const ip = "192.0.2.80";
const settings = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "codex/verification-send-pilot",
  CIVIC_PREVIEW_DATABASE_URL: process.env.DATABASE_URL,
  CIVIC_GMAIL_PILOT: "owner-only",
  CIVIC_GMAIL_OWNER_EMAIL: owner,
  CIVIC_GMAIL_IP_SECRET: ipSecret,
  CIVIC_GMAIL_CLIENT_ID: "test-client",
  CIVIC_GMAIL_CLIENT_SECRET: "fake-secret-value",
  CIVIC_GMAIL_REFRESH_TOKEN: "fake-refresh-value",
};
Object.assign(process.env, settings);
process.env.DATABASE_URL = "postgres://fixture:fixture@db.civic.invalid/other";

const localFetch = globalThis.fetch;
let mode = "ok",
  auth = 0,
  messages = [];
globalThis.fetch = async (input, init) => {
  const url = String(input.url ?? input);
  if (url === "https://api.civic.invalid/sql") return localFetch(input, init);
  if (/^http:\/\/127\.0\.0\.1:3273\//.test(url)) return localFetch(input, init);
  if (url === "https://oauth2.googleapis.com/token") {
    auth++;
    if (mode === "offline") throw Error("fake-secret-value");
    if (mode === "revoked") return new Response(null, { status: 400 });
    return Response.json({
      token_type: "Bearer",
      scope: mode === "wide" ? scope + " other" : scope,
      access_token: "fake-access-value",
    });
  }
  if (url === "https://gmail.googleapis.com/gmail/v1/users/me/messages/send") {
    const req = new Request(input, init);
    const data = await req.json();
    const raw = Buffer.from(data.raw, "base64url").toString();
    const [head, encoded] = raw.split("\r\n\r\n");
    const body = Buffer.from(encoded, "base64").toString();
    messages.push({
      valid:
        req.method === "POST" &&
        req.headers.get("authorization") === "Bearer fake-access-value" &&
        head.startsWith(
          `From: ${owner}\r\nTo: ${owner}\r\nSubject: CivicHands verification code\r\nMIME-Version:`,
        ) &&
        !/^(?:cc|bcc):/im.test(head) &&
        /^Your CivicHands verification code is \d{6}\.\r\n\r\nIt expires in 30 minutes\. If you didn’t request it, ignore this email\.$/.test(
          body,
        ),
      code: body.match(/\b\d{6}\b/)?.[0],
    });
    if (mode === "timeout")
      throw new DOMException("fake-access-value", "TimeoutError");
    if (mode === "quota") return new Response(null, { status: 429 });
    return Response.json({ id: "test-only" });
  }
  throw Error("Unexpected outbound request in fake Gmail test");
};

// Fixture controls use parent/child IPC. No test HTTP endpoint or file of codes.
process.on("message", async ({ operation, value }) => {
  if (!operation) return;
  const [{ id } = {}] = (
    await db.query("select id from users where email = $1", [owner])
  ).rows;
  if (operation === "bind")
    settings.CIVIC_GMAIL_OWNER_ID = process.env.CIVIC_GMAIL_OWNER_ID = id;
  if (operation === "newCycle") {
    await db.query(
      "update users set email_verified_at=null, helper_status='rejected', verification_issued_at=null where id=$1",
      [id],
    );
    await db.query(
      "update helper_applications set status='rejected' where user_id=$1",
      [id],
    );
  }
  if (operation === "legacy") {
    const digest = createHash("sha256")
      .update(JSON.stringify([id, owner, value]))
      .digest("hex");
    await db.query(
      "update users set verification_digest=$1, verification_issued_at=now(), verification_attempts=0 where id=$2",
      [digest, id],
    );
  }
  if (operation === "mode") mode = value;
  if (operation === "config") Object.assign(process.env, settings, value);
  if (operation === "age") {
    const interval = value + " minutes";
    await db.query(
      "update users set verification_requested_at=verification_requested_at-$1::interval,verification_issued_at=verification_issued_at-$1::interval where id=$2",
      [interval, id],
    );
    await db.query(
      "update verification_dispatches set created_at=created_at-$1::interval",
      [interval],
    );
  }
  if (operation === "cap") {
    await db.exec("delete from verification_dispatches");
    const ipKey = createHmac("sha256", ipSecret).update(ip).digest("hex");
    await db.query(
      `insert into verification_dispatches (user_id, ip_key, created_at)
      select u.id, $1, now() - interval '8 minutes' from users u, generate_series(1,$2::int)
      where email=$3`,
      [
        value === "ip" ? ipKey : "other",
        { account: 3, ip: 6, global: 10, clear: 0 }[value],
        value === "account" ? owner : "neighbor@example.test",
      ],
    );
  }
  const [member] = (
    await db.query(
      "select role,helper_status,verification_attempts,verification_delivery,verification_digest is not null as active, email_verified_at is not null as verified from users where id=$1",
      [id ?? null],
    )
  ).rows;
  const count = (
    await db.query("select count(*)::int as total from verification_dispatches")
  ).rows[0].total;
  const verifiedEvents = (
    await db.query(
      "select count(*)::int as total from audit_events where action='email.verified' and actor_id=$1",
      [id ?? null],
    )
  ).rows[0].total;
  process.send({ operation, auth, messages, member, count, verifiedEvents });
});
