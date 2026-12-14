# CivicHands supervised pilot

## Launch scope and daily review

Production accepts public cleanups and non-emergency city issues. All submissions start pending. No new private requests, private matching or helper applications are enabled on Vercel. Residents can report anonymously, and signed-in members may claim an approved cleanup. City issues stay separate and require direct contact with the city for service.

Sign in with a staff account and open [Reports needing review](https://civichands.vercel.app/admin?review=pending). Check the queue manually. There are no automatic notifications. Inspect all public wording, the general area, city and any pin before approval. Decline sensitive or unsafe reports. Request edits from a signed-in author where possible. Use **Hide from map** with a moderation reason to take a published report down. Staff updates are public under the staff name.

## Run a private rehearsal

Use Node 22 or newer and a clean checkout with no database or admin settings. Run `npm ci`, `npm run lint`, and `npm run build`. Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an installed Chromium binary. Run `npm test`. It starts a fresh local server on 127.0.0.1 port 3271 and shuts it down after the browser test.

For manual checks of the public launch run `npm run pilot`. For the additional private workflows in the table below, run `CIVIC_REHEARSE_PRIVATE=1 npm run pilot` and open the local address printed by Next. Keep this process local or behind owner-only access. Confirm the private test banner before entering anything. Use fictional data only. The test preload runs the repository migrations in memory with PGlite and serves Neon HTTP queries for a fixture hostname in the same process. Restarting clears all changes. It exercises application authentication, SQL, moderation and server actions. It does not exercise Neon networking, real parallel PostgreSQL connections or Vercel routing.

Use separate browser profiles or sign out between roles. These accounts exist only in the disposable process and share the fixture password `Test-neighbors-42`.

| Account | Exercise |
| --- | --- |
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
5. Before merging, check the production migration history through 0006 and the administrator recovery settings. The production build runs migrations and bootstrap scripts. Migration `0007_hitchcock_default.sql` sets the default for `needs.city` to Hitchcock for new reports that omit the city. Existing locations stay unchanged. After deployment, confirm migration 0007 ran and check the homepage, report form, sign-in, public feed and review queue without submitting test reports.

## Rollback

For the Hitchcock release, restore the previous verified moderated deployment and revert the application change if needed. Reverting the app alone leaves the SQL default as Hitchcock. To restore the previous default, add a new forward migration setting `needs.city` back to its prior default and update the schema to match. Preserve migration 0007, all reports and the audit history. Check the form default and database default together.

For rehearsal, stop the pilot process to discard the in-memory database. If restoring a pre-pilot build, restrict access first. Those builds accept private requests and can reveal exact locations to helpers after completion. Keep private intake paused and verify permissions, the homepage, sign-in, review queue and public feed before reopening.
