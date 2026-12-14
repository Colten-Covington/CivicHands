import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { getViewer, isAdmin, isStaff } from "@/lib/auth";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET() {
  const viewer = await getViewer();
  if (!isStaff(viewer)) return new Response(null, { status: 403, headers });
  try {
    const db = getDb();
    const [reports, helpers] = await Promise.all([
      db.execute(sql`
        select count(*)::int as total, max(updated_at) as latest from needs
        where review_status = 'pending'
      `),
      viewer && isAdmin(viewer) ? db.execute(sql`
        select count(*) filter (where helper_status = 'pending')::int as total,
          count(*) filter (where verification_requested_at is not null
            and (verification_issued_at is null or verification_requested_at > verification_issued_at))::int as requests,
          max(greatest(verification_requested_at, email_verified_at,
            (select max(created_at) from helper_applications where user_id = users.id and status = 'pending'))) as latest
        from users where id <> ${viewer.id} and suspended_at is null and not must_change_password and (helper_status = 'pending' or verification_requested_at is not null)
      `) : null,
    ]);
    return Response.json({ reports: reports.rows[0], helpers: helpers?.rows[0] }, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
