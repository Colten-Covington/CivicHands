// Loaded only by the local pilot command. No database service, persisted data or real credentials.
import { scryptSync, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

if (process.env.VERCEL || process.env.DATABASE_URL)
  throw new Error("Use a clean local environment for the pilot");
process.env.DATABASE_URL = "postgres://fixture:fixture@db.civic.invalid/pilot";
process.env.ADMIN_EMAILS = "";
process.env.CIVIC_SYNTHETIC = "1";
export const db = new PGlite();
const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8"));
for (const { tag } of journal.entries) {
  await db.exec(readFileSync("drizzle/" + tag + ".sql", "utf8"));
}

for (const [name, role, status] of [
  ["Neighbor", "member", "none"],
  ["Helper", "member", "approved"],
  ["Reviewer", "moderator", "none"],
  ["Steward", "admin", "none"],
]) {
  const salt = randomBytes(16);
  const hash =
    "scrypt$" +
    salt.toString("base64") +
    "$" +
    scryptSync("Test-neighbors-42", salt, 64).toString("base64");
  await db.query(
    "INSERT INTO users(display_name,email,password_hash,role,helper_status) VALUES ($1,$2,$3,$4,$5)",
    [name, name.toLowerCase() + "@example.test", hash, role, status],
  );
}

await db.exec(`INSERT INTO needs(title, description, kind, category, location, status, latitude, longitude) VALUES
('Garden watering', 'Water the planters beside the community garden gate.', 'public_cleanup', 'Community garden or watering help', 'Sample park', 'open', 29.350,-95.018),
('Sidewalk repair', 'Uneven paving at a public crossing. Please leave repairs to trained crews.', 'city_hazard', 'Pothole, sidewalk, or curb issue', 'Sample crossing', 'referred', 29.346,-95.011)`);

// The app still uses its Neon HTTP driver. Return raw Postgres rows from the
// in-memory database for this test host, including transactional batch semantics.
async function execute(client, { query, params }) {
  const result = await client.query(query, params, { rowMode: "array" });
  const rows = result.rows.map((row) =>
    row.map((value) => {
      if (value === null) return null;
      if (value instanceof Date)
        return value.toISOString().replace("T", " ").replace("Z", "+00");
      if (typeof value === "boolean") return value ? "t" : "f";
      if (typeof value === "object") return JSON.stringify(value);
      return String(value);
    }),
  );
  return {
    rows,
    fields: result.fields,
    rowCount: result.affectedRows ?? rows.length,
  };
}
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input) !== "https://api.civic.invalid/sql")
    return originalFetch(input, init);
  const body = JSON.parse(init.body);
  if (!body.queries) return Response.json(await execute(db, body));
  const results = await db.transaction(async (tx) => {
    const batch = [];
    for (const query of body.queries) batch.push(await execute(tx, query));
    return batch;
  });
  return Response.json({ results });
};
