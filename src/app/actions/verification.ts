"use server";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { actorPublicName } from "@/lib/audit";
import { getViewer, isAdmin } from "@/lib/auth";

function digest(id: string, email: string, code: string) {
  return createHash("sha256").update(JSON.stringify([id, email, code])).digest("hex");
}

export async function requestVerification(): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return fail("Sign in with your own password to continue.");
  const [requested] = await getDb().update(users)
    .set({ verificationRequestedAt: sql`now()` })
    .where(and(eq(users.id, viewer.id), isNull(users.emailVerifiedAt),
      sql`(verification_requested_at is null or verification_requested_at < now() - interval '5 minutes')`))
    .returning({ id: users.id });
  if (!requested) return fail("If you already requested a code, please wait five minutes before asking again.");
  revalidatePath("/account");
  revalidatePath("/admin");
  return ok("An administrator will email your code. Delivery is manual and may take a little time.");
}

type Draft = { message: string; email?: string; body?: string } | null;

// The authenticated administrator opens the draft locally. No codes in page data, logs or audit notes.
export async function prepareVerification(_prev: Draft, form: FormData): Promise<Draft> {
  const viewer = await getViewer();
  const id = z.uuid().safeParse(form.get("userId"));
  if (!viewer || !isAdmin(viewer) || !id.success || id.data === viewer.id)
    return { message: "A different administrator must prepare this email." };
  const [member] = await getDb().select({ email: users.email }).from(users)
    .where(eq(users.id, id.data)).limit(1);
  if (!member || !z.email().safeParse(member.email).success) return { message: "Check this account." };
  const code = randomBytes(8).toString("hex").toUpperCase();
  const issued = await getDb().execute(sql`
    with issued as (
      update users set verification_digest = ${digest(id.data, member.email, code)},
        verification_issued_at = now(), verification_attempts = 0
      where id = ${id.data} and email = ${member.email} and email_verified_at is null
        and verification_requested_at is not null and suspended_at is null and not must_change_password
        and (verification_issued_at is null or verification_issued_at < now() - interval '60 seconds')
      returning id
    )
    insert into audit_events (actor_id, actor_role, actor_public_name, action, target_type, target_id, public_summary)
    select ${viewer.id}, 'admin', ${actorPublicName(viewer)}, 'email.prepared', 'user', id,
      'An administrator prepared an email verification code.' from issued returning target_id
  `);
  if (!issued.rows.length) return { message: "Refresh to check the request. Wait one minute between codes." };
  revalidatePath("/admin");
  return {
    message: "Open the draft and press Send. Use only the address shown. This code expires in 30 minutes.",
    email: member.email,
    body: `Your CivicHands verification code is ${code}.\n\nSign in at https://civichands.vercel.app/account and enter this code under Verify your email. It expires 30 minutes after it was prepared. Do not share it. If you did not request a code, ignore this email.`,
  };
}

export async function verifyEmail(_prev: ActionState, form: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return fail("Sign in with your own password to continue.");
  const code = String(form.get("code") ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-F0-9]{16}$/.test(code)) return fail("Enter the 16 characters from your email.");
  const [member] = await getDb().select({ email: users.email }).from(users).where(eq(users.id, viewer.id)).limit(1);
  if (!member) return fail("Please sign in again.");
  const hash = digest(viewer.id, member.email, code);
  // The row lock on update serializes concurrent guesses. Only a successful transition creates an event.
  const result = await getDb().execute(sql`
    with attempt as (
      update users set verification_attempts = verification_attempts + 1,
        email_verified_at = case when verification_digest = ${hash} then now() end,
        verification_requested_at = case when verification_digest = ${hash} then null else verification_requested_at end,
        verification_digest = case when verification_digest = ${hash} or verification_attempts >= 4 then null else verification_digest end
      where id = ${viewer.id} and email = ${member.email} and suspended_at is null and not must_change_password
        and email_verified_at is null and verification_digest is not null and verification_attempts < 5
        and verification_issued_at > now() - interval '30 minutes'
      returning id, email_verified_at
    )
    insert into audit_events (actor_id, actor_role, action, target_type, target_id, public_summary)
    select id, ${viewer.role}, 'email.verified', 'user', id, 'A member verified their email address.'
      from attempt where email_verified_at is not null returning target_id
  `);
  revalidatePath("/account");
  if (!result.rows.length) return fail("That code is incorrect, expired or used. Check your latest email or request a new code.");
  revalidatePath("/admin");
  return ok("Email verified.");
}
