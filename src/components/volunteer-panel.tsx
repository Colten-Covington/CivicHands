import { eq, sql } from "drizzle-orm";
import { applyAsHelper } from "@/app/actions/needs";
import { requestVerification, verifyEmail } from "@/app/actions/verification";
import { ActionForm } from "@/components/action-form";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import type { Viewer } from "@/lib/auth";
import { interests, experienceLevels } from "@/lib/volunteer";

const descriptions = {
  none: "Choose how you’d like to help in Hitchcock. First-time volunteers are welcome.",
  pending: "Application received. An administrator will review your application and check your email verification before approval. Return here for your decision.",
  approved: "You’re an approved trusted helper. Thank you for volunteering!",
  rejected: "Your last application was declined. You can apply again.",
  revoked: "Your helper access was revoked. Contact an administrator with any questions.",
};

export async function VolunteerPanel({ viewer }: { viewer: Viewer }) {
  const [member] = await getDb().select({
    email: users.email, verified: users.emailVerifiedAt, requested: users.verificationRequestedAt,
    codeFormat: sql<string>`case when verification_digest ~ '^[a-f0-9]{64}$'
      and verification_issued_at > now() - interval '30 minutes' then 'legacy' else 'numeric' end`,
    delivery: sql<string | null>`case
      when verification_issued_at >= verification_requested_at and verification_delivery is not null
        then case when verification_issued_at <= now() - interval '30 minutes'
          then 'expired' else verification_delivery end
      end`,
  }).from(users).where(eq(users.id, viewer.id));
  if (viewer.mustChangePassword || !member) return null;
  const { delivery } = member;
  const legacy = member.codeFormat === "legacy";
  const instructions = delivery === "expired"
    ? "Your code expired. Request another code."
    : delivery === "sent"
    ? "Check your inbox. Enter your code within 30 minutes of issue."
    : delivery === "uncertain"
      ? "Delivery is uncertain. If your code arrives, enter it within 30 minutes of issue. Wait until it expires before requesting another."
      : member.requested
        ? "Code requested. An administrator will email you manually. Delivery may take time. Enter the newest code within 30 minutes of issue."
        : "You can verify now or apply first. Your code will come by email.";
  const canApply = viewer.helperStatus === "none" || viewer.helperStatus === "rejected";
  return <section className="panel volunteer-panel" id="helper">
    <p className="eyebrow">Hitchcock volunteers</p>
    <h2>{canApply ? "Become a trusted helper" : "Trusted helper status"}</h2>
    <p role="status">{descriptions[viewer.helperStatus]}</p>
    {viewer.role === "admin" && <p>Another administrator must review your application and handle any manual verification. This does not affect your work reviewing others.</p>}
    <p className="muted">Any signed-in neighbor can claim an approved public cleanup. Private requests are still paused.</p>
    {canApply && <ActionForm action={applyAsHelper} submitLabel="Submit application" pendingLabel="Submitting…">
      <label>How would you like to help?
        <select name="motivation" required defaultValue=""><option value="" disabled>Choose an interest</option>
          {interests.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label>Volunteer experience
        <select name="experience" required defaultValue=""><option value="" disabled>Choose your experience</option>
          {experienceLevels.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="checkbox"><input type="checkbox" name="agree" required/>I’ll respect privacy, work only where I have permission and leave hazards to trained crews. I understand an administrator must approve me and can revoke access.</label>
      <small>Only administrators review your answers and account email. The public log records application activity without your answers. {member.verified ? "" : "Applying also requests an email verification code."}</small>
    </ActionForm>}
    <div className="email-check" id="verify">
      <h3>{member.verified ? "Email verified" : "Verify your email"}</h3>
      <p>{member.email}</p>
      {!member.verified && <>
        <p>{instructions}</p>
        {member.requested && <ActionForm action={verifyEmail} submitLabel="Verify email">
          <label>Verification code
            <input name="code" type="text" inputMode={legacy ? "text" : "numeric"}
              autoComplete="one-time-code" spellCheck={false} maxLength={24}
              required placeholder={legacy ? "16 characters" : "6 digits"}/>
          </label>
        </ActionForm>}
        <ActionForm action={requestVerification} submitLabel={member.requested ? "Request another code" : "Request email code"} buttonClassName="secondary-button"/>
      </>}
    </div>
  </section>;
}
