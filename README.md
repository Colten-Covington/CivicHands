# CivicHands

CivicHands is a community-care board for reporting local needs, coordinating safe volunteer help, and keeping city-managed hazards visible.

**Public pilot scope** · Moderated neighborhood, park and permission-based graffiti cleanups and non-emergency city issues only. Volunteers can claim approved cleanups. The independent board does not dispatch crews or submit service tickets. Trusted helper applications are open at `/volunteer`. Applicants verify their email with a code sent manually by an administrator before approval. New private requests and private matching remain paused. The broader workflows below are available for synthetic rehearsal only.

## Principles

- No points, streaks, rankings, or competitive leaderboards.
- Public cleanup and private neighbor assistance are separate workflows.
- Dangerous roadway, utility, tree, and infrastructure issues are referred to the proper city service.
- Exact addresses and sensitive details for neighbor requests are never public.
- Reports are reviewed before publication; hateful, harassing, or demeaning content is not allowed.
- Trust comes from verified completion history and community references.

## Private pilot

See the [rehearsal, launch checks and rollback guide](docs/pilot.md). Run `npm run pilot` after a build for an isolated, in-memory rehearsal with fictional users. Vercel previews ignore the shared `DATABASE_URL` and use sample mode unless a separate `CIVIC_PREVIEW_DATABASE_URL` is explicitly configured.

## Local setup

1. Copy `.env.example` to `.env.local` and add a Neon `DATABASE_URL`.
2. Set `ADMIN_EMAILS` to the email address(es) of the first administrator(s). For a fresh deployment, set `ADMIN_TEMP_PASSWORD` to provision the first admin (see [Administrator temporary passwords](#administrator-temporary-passwords)).
3. Run `npm install`.
4. Run `npm run db:migrate` (or `npm run db:push` for a throwaway database; don't later run migrations against a pushed database without baselining it, see [Migration errors](#migration-errors)).
5. For a fresh database, run `npm run db:bootstrap-admins`, remove the temporary password from the environment, then run `npm run dev` and sign in to change it. Signing up with an unverified address never grants staff access. Manage roles from `/admin`.

Without `DATABASE_URL`, the home page shows clearly labeled sample reports, accounts are disabled, and the report API returns a service-unavailable response. With a database, only real reports are shown.

The map uses OpenStreetMap street tiles by default, OpenFreeMap vector tiles for 3D buildings, and U.S. Geological Survey imagery for the satellite view. These third-party tile services require a network connection; if a provider is unavailable, switch views or try again later.

For production, configure `DATABASE_URL` in the deployment environment. Vercel runs the Drizzle migrations, then applies `ADMIN_TEMP_PASSWORD` if it's set, automatically during production builds when `DATABASE_URL` is set; production builds without it skip migrations and use sample data, and preview builds do not modify the production database. Create the administrator accounts before sharing the site publicly, set `NODE_ENV=production` (secure cookies), and set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` when running more than one instance.

### Migration errors

`npm run db:migrate` and the Vercel build run `scripts/migrate.mjs`, which prints the database host, the migrations it found, and on failure the underlying Postgres error (code, detail, failing query) with a hint. (`drizzle-kit migrate` hides these behind `exited with 1`.)

If it reports that a type or table **already exists** (codes `42710`/`42P07`), the database schema was created with `db:push` and has no migration history. If that schema matches the current migrations, record them as applied without running them by putting the production `DATABASE_URL` in `.env.local` and running `npm run db:migrate:baseline`, then redeploy. Otherwise, point `DATABASE_URL` at an empty database.

## Roles and workflows (including rehearsal features)

| Who | Can do |
| --- | --- |
| Visitor | Browse the map, submit a public cleanup or city-hazard report for review, read each published report's history, read the transparency log |
| Member (signed in) | Change their password, submit reports for review (10 per day), revise wording when requested, claim approved community cleanup, mark claimed work complete, apply to become a vetted helper, accept or decline offers on their own neighbor requests, send private lost/found pet sightings |
| Vetted helper | Everything a member can do, plus offer help on neighbor support requests |
| Moderator | Review and approve reports, request respectful wording changes, revise or decline anonymous reports, change status, post public updates, hide or restore reports |
| City official | Everything a moderator can do |
| Administrator | Everything a city official can do, plus vet helpers, revoke helper status, designate moderators, city officials, and administrators, suspend accounts, set a new password for another account, clear sign-in lockouts, sign accounts out of all devices, and view and filter the full audit log |

- Public reports do not require an account, but stay private until a moderator, city official, or administrator reviews and approves them. At-home neighbor-support requests require an account so requesters can choose a vetted helper and keep a private history.
- Moderators can ask signed-in reporters to revise wording before publication. Anonymous reports cannot be returned to an unauthenticated author, so staff must rewrite and approve them or decline them.
- **Community cleanup:** any signed-in member can claim an open report; they can release it or mark it complete.
- **City referral:** volunteers can’t claim these. Staff post updates. The app does not send a service request to the city.
- **Report locations:** reporters can request device GPS, tap the map, enter an address/landmark, describe an approximate area and private directions separately, or submit without a pin. A missing pin never blocks a report.
- **Neighbor support:** only vetted helpers can offer on ordinary requests; the requester picks a helper, and only that helper sees exact directions and private notes while the assignment is active. Signed-in members may send private lost/found pet sightings; exact pet holding locations stay hidden. Jump-start requests require matching helper-reported equipment and confirmation that the vehicle is safely off-road, a standard 12V system, and hazard-free. This is a community match, not roadside or mechanical service.
- **Professional/emergency handoffs:** the tow category opens official Texas towing guidance; it does not dispatch a provider. Missing-person reports and searches are not hosted; users are directed to law enforcement, 911 for immediate danger, and Texas DPS resources.

## Privacy and the audit trail

Every state change writes an append-only `audit_events` row in the same database batch as the change.

- **Public (`/transparency` and each report's history):** what happened, when, and the actor's role. City officials and administrators act in a public capacity and are named with their title. Residents and helpers are never named.
- **Private:** requested wording feedback is visible only to the report's signed-in author and administrators; moderation reasons, suspension reasons, helper vetting notes, and affected account details are administrators-only.
- **Never public:** emails, password hashes, helper applications, offer messages, and exact neighbor-support locations. On the public map and `/api/needs`, neighbor-support pins are rounded to roughly 1 km.

Passwords are hashed with scrypt. Session tokens are random, stored only as SHA-256 hashes, and sent as `httpOnly`, `SameSite=Lax` cookies. Accounts lock for 15 minutes after 5 failed sign-ins, and suspending an account signs it out everywhere.

### Passwords without email

There is no email-based password reset yet, so:

- **Members** change their own password from **Your account → Password** (requires the current password; other devices are signed out).
- **Administrators** can set a temporary password for any other account, including other administrators, from **Admin → Users & roles → Manage → Set a new password**. They must re-enter their own password; the account is unlocked and signed out everywhere, and the change is recorded in the audit log (the password itself never is). Share it privately.
- **If no administrator can sign in** (for example, the only administrator forgot their password), use `ADMIN_TEMP_PASSWORD` below. Alternatively, someone with database access can put the `DATABASE_URL` in `.env.local` and run `npm run user:set-password -- admin@example.org`, which prompts for the password without echoing it.

Whoever signs in with a temporary password is sent to **Your account → Password** and must choose a new one; until then, administrator and city official tools are paused.

### Administrator temporary passwords

Set `ADMIN_TEMP_PASSWORD` (at least 12 characters) alongside `ADMIN_EMAILS` in the deployment environment (in Vercel, the Production environment), then deploy. During the production build, after migrations, `scripts/bootstrap-admins.mjs` goes through each `ADMIN_EMAILS` address:

| Account | While there's no active administrator | Once an administrator exists |
| --- | --- | --- |
| Doesn't exist | Created as an administrator (display name "Administrator") with the temporary password | Skipped; sign up, then have an administrator grant the role |
| Exists, administrator | Temporary password set | Temporary password set |
| Exists, not an administrator | Promoted and temporary password set | Skipped |
| Suspended | Skipped | Skipped |

Setting the temporary password also clears any sign-in lockout, signs the account out everywhere, and writes a system audit event. The password is never logged.

Each distinct value is applied to an account **once**, even if a later deployment changes the configured value and then rolls back to an earlier one. Later deploys with an already-applied `ADMIN_TEMP_PASSWORD` leave the account alone, so they won't undo the password the administrator chose. To recover a forgotten administrator password, change `ADMIN_TEMP_PASSWORD` to a new value and redeploy. Remove the variable once the administrator has signed in and picked their own password; anyone who can read the deployment's environment variables can sign in as these administrators until then. Locally, run `npm run db:bootstrap-admins`; it reads `.env.local`.

## MVP roadmap

- Automated transactional email and password reset
- Organization verification and in-app messaging between requesters and helpers
- Completion evidence workflows
- Photo uploads with EXIF removal and moderation
- City-service referral adapters and status follow-up
- Private neighbor consent and helper approval
- Business service pledges, background-check policy, and insurance indicators
- Resident abuse reporting and IP-based rate limits
- Geographic search without exposing vulnerable residents' locations
