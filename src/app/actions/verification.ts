"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { actorPublicName } from "@/lib/audit";
import { getViewer, isAdmin } from "@/lib/auth";
import { checkCode, issueCode } from "@/lib/verification-code";
import { deliverVerification } from "@/lib/verification-delivery";

export async function requestVerification(): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return fail("Sign in with your own password to continue.");
  const [requested] = await getDb().update(users)
    .set({ verificationRequestedAt: sql`now()` })
    .where(and(eq(users.id, viewer.id), isNull(users.emailVerifiedAt),
      sql`suspended_at is null and not must_change_password
        and (verification_delivery is distinct from 'uncertain' or verification_issued_at <= now() - interval '30 minutes')
        and (verification_requested_at is null or verification_requested_at < now() - interval '5 minutes')`))
    .returning({ id: users.id });
  if (!requested) return fail("Check your current request. Wait five minutes between requests, or 30 minutes if delivery is uncertain.");
  const outcome = await deliverVerification(viewer.id);
  revalidatePath("/account");
  revalidatePath("/admin");
  if (outcome === "sent") return ok("Check your inbox for your verification code.");
  if (outcome === "uncertain") return ok("Delivery is uncertain. Check your inbox before requesting another code in 30 minutes.");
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
  const { code, hash } = await issueCode(id.data, member.email);
  const issued = await getDb().execute(sql`
    with issued as (
      update users set verification_digest = ${hash},
        verification_issued_at = now(), verification_attempts = 0, verification_delivery = null
      where id = ${id.data} and email = ${member.email} and email_verified_at is null
        and verification_requested_at is not null and suspended_at is null and not must_change_password
        and (verification_issued_at is null or verification_issued_at < now() - interval '60 seconds')
        and (verification_delivery is null or verification_issued_at <= now() - interval '30 minutes'
          or (verification_delivery = 'sent' and verification_requested_at > verification_issued_at))
      returning id
    )
    insert into audit_events (actor_id, actor_role, actor_public_name, action, target_type, target_id, public_summary)
    select ${viewer.id}, 'admin', ${actorPublicName(viewer)}, 'email.prepared', 'user', id,
      'An administrator prepared an email verification code.' from issued returning target_id
  `);
  if (!issued.rows.length) return { message: "Refresh to check the request. An active automatic code is protected for 30 minutes. Wait one minute between manual codes." };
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
  const invalid = "That code is incorrect, expired or used. Check your latest email or request a new code.";
  const [member] = await getDb().select({ email: users.email, digest: users.verificationDigest }).from(users)
    .where(and(eq(users.id, viewer.id), isNull(users.emailVerifiedAt),
      sql`verification_attempts < 5 and verification_issued_at > now() - interval '30 minutes'`)).limit(1);
  if (!member?.digest) {
    revalidatePath("/account");
    return fail(invalid);
  }
  const { matches, error } = await checkCode(viewer.id, member.email, String(form.get("code") ?? ""), member.digest);
  if (error) return fail(error);
  // Match the original digest so a concurrent replacement never inherits a stale attempt.
  // The row lock on update serializes concurrent guesses. Only a successful transition creates an event.
  const result = await getDb().execute(sql`
    with attempt as (
      update users set verification_attempts = verification_attempts + 1,
        email_verified_at = case when ${matches}::boolean then now() end,
        verification_requested_at = case when ${matches}::boolean then null else verification_requested_at end,
        verification_delivery = case when ${matches}::boolean or verification_attempts >= 4 then null else verification_delivery end,
        verification_digest = case when ${matches}::boolean or verification_attempts >= 4 then null else verification_digest end
      where id = ${viewer.id} and email = ${member.email} and suspended_at is null and not must_change_password
        and email_verified_at is null and verification_digest = ${member.digest} and verification_attempts < 5
        and verification_issued_at > now() - interval '30 minutes'
      returning id, email_verified_at
    )
    insert into audit_events (actor_id, actor_role, action, target_type, target_id, public_summary)
    select id, ${viewer.role}, 'email.verified', 'user', id, 'A member verified their email address.'
      from attempt where email_verified_at is not null returning target_id
  `);
  revalidatePath("/account");
  if (!result.rows.length) return fail(invalid);
  revalidatePath("/admin");
  return ok("Email verified.");
}
