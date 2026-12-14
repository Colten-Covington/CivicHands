# CivicHands supervised pilot

## Launch scope and daily review

Production accepts public cleanups and non-emergency city issues. All submissions start pending. Trusted helper applications are open. Private requests and private matching stay disabled on Vercel. Residents can report anonymously, and signed-in members may claim an approved cleanup. City issues stay separate and require direct contact with the city for service.

Sign in with a staff account and open [Reports needing review](https://civichands.vercel.app/admin?review=pending). Keep the administration tab open for updated counts and optional browser alerts. Check the queue manually if your device suspends the tab. Inspect all public wording, the general area, city and any pin before approval. Decline sensitive or unsafe reports. Request edits from a signed-in author where possible. Use **Hide from map** with a moderation reason to take a published report down. Staff updates are public under the staff name.

## Trusted helpers in Hitchcock

1. Share [volunteer signup](https://civichands.vercel.app/volunteer). A resident creates an account or signs in, chooses a cleanup interest and experience level, and agrees to the guidelines. The application is saved immediately. Email verification and administrator approval are separate. Existing members may also request verification on their account page.
2. Open [Helper vetting](https://civichands.vercel.app/admin?tab=helpers) privately. Enable browser alerts for this tab if desired. Report counts are available to staff. Only admins see helper and email queues. Alerts contain no names or report details. Counts refresh every 30 seconds and on focus. Click the queue link to reload the list. The browser may delay alerts while asleep or in the background. No alerts are delivered after the tab closes.
3. For a requested address, select **Prepare verification email**, then **Open email draft**. Check your sending address and the recipient, then press Send in your own mail app. This reveals your sending address to the applicant. If no mail app opens, copy the message into a new email addressed to the exact address shown. A prepared draft is not evidence of delivery. Never send a code to a substitute address or share the admin screen.
4. The applicant signs in to [their account](https://civichands.vercel.app/account) and enters or pastes the six-digit code, including any leading zeros. Codes are account-specific, stored as salted hashes, expire 30 minutes after preparation, and stop working after five incorrect attempts or one success. Applicants can repeat requests after five minutes. Admins can prepare replacements after a minute, invalidating old codes. Earlier applicants can request a code from their account.
5. Reload the queue. Verify suitability separately before approval. Confirm the person understands public cleanup limits, permissions and privacy. Email verification alone is not a background check. Record a decision, omitting identifying details in notes. The applicant sees their status in their account. Another administrator must handle your own verification and review. Use **Revoke** to remove trust. Private intake remains disabled regardless of the decision.

## Run a private rehearsal

Use Node 22 or newer and a clean checkout with no database or admin settings. Run `npm ci`, `npm run lint`, and `npm run build`. Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an installed Chromium binary. Run `npm test`. It starts disposable local servers on 127.0.0.1 ports 3271 and 3272 and shuts them down after the browser tests.

For manual checks of the public launch run `npm run pilot`. For the additional private workflows in the table below, run `CIVIC_REHEARSE_PRIVATE=1 npm run pilot` and open the local address printed by Next. Keep this process local or behind owner-only access. Confirm the private test banner before entering anything. Use fictional data only. The test preload runs the repository migrations in memory with PGlite and serves Neon HTTP queries for a fixture hostname in the same process. Restarting clears all changes. It exercises application authentication, SQL, moderation and server actions. It does not exercise Neon networking, real parallel PostgreSQL connections or Vercel routing.

Use separate browser profiles or sign out between roles. These accounts exist only in the disposable process and share the fixture password `Test-neighbors-42`.

| Account | Exercise |
| --- | --- |
| steward@example.test | Administrator. Prepare a draft for a fictional applicant, copy the code into their signed-in test browser and check the approval gate. Never send test emails. |
| neighbor@example.test | From the homepage choose **Report a need**. Type a fictional general area, continue without a pin, choose yardwork and sign in. Add fictional private directions. Submit and open the pending report. |
| reviewer@example.test | Open **Manage reports** from the header or account page. Review all public text and the general area. Open **Manage**, select **Approve and publish** and record the review. The private directions should be absent. |
| helper@example.test | Find the approved report in the list, offer to help and check that directions are hidden. As the neighbor, accept from **Your reports**. Refresh as helper to see directions. Complete the task and refresh to confirm access ends. |
| Any signed-in member | Claim **Garden watering**, release it and verify the public history. **Sidewalk repair** should only offer city updates. A towing selection leads to external guidance with no submission. |

The browser test also checks denied GPS, phone widths down to 320 pixels, category changes, a pin across sign-up, competing cleanup claims, anonymous city reporting, hidden details in the public API and the audit trail. It blocks external tiles to exercise list access independently of map service availability.

## Before expanding beyond the cleanup and city pilot

1. Keep release approval separate from the rehearsal. Vercel previews default to a read-only sample board. Only set `CIVIC_PREVIEW_DATABASE_URL` for an isolated, migrated database containing synthetic records. Never use a production connection for a preview. Keep access restricted.
2. Confirm a named reviewer and backup will monitor the queue, an administrator can vet and revoke helpers, and at least one vetted helper is available before inviting neighbor requests. Define availability, a contact for corrections or abuse, and how long private information may be retained. Sign-up does not verify email ownership. Do not rely on an unverified email to grant staff access.
3. Review the title, description, city, general area and any public pin before publication. Reject unsafe locations or identifying information. Request edits where possible. Private directions go to the reporter and the currently accepted vetted helper. Pet locations stay private. Closing a task prevents further retrieval by the helper, but cannot recall information already viewed.
4. Confirm the city contact and escalation process before arranging direct city handoffs. The board does not transmit requests to city departments or dispatch responders. Keep professional dispatch and missing-person intake out of scope.
5. Before merging, confirm migrations through 0007 and an active admin. Production migration 0008 adds verification state to users. It does not verify anyone or change any role, application or report. After deployment, check the migration history, homepage, signup, sign-in and private queue access without submitting public test records.

## Rollback

For the volunteer release, pause access to admin vetting before rolling back. The earlier build lacks the verification gate. Prefer a forward fix. If necessary, restore the moderated Hitchcock deployment at `e9cf8c1` and revert the volunteer change. Preserve verification columns, applications and history. Do not review applications until the gate is restored.

For the earlier Hitchcock location release, restore the previous verified moderated deployment and revert the application change if needed. Reverting the app alone leaves the SQL default as Hitchcock. To restore the previous default, add a new forward migration setting `needs.city` back to its prior default and update the schema to match. Preserve migration 0007, all reports and the audit history. Check the form default and database default together.

For rehearsal, stop the pilot process to discard the in-memory database. If restoring a pre-pilot build, restrict access first. Those builds accept private requests and can reveal exact locations to helpers after completion. Keep private intake paused and verify permissions, the homepage, sign-in, review queue and public feed before reopening.
