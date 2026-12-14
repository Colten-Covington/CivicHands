import "server-only";

// Private matching is available only in the disposable local rehearsal.
// Neither request parameters nor a Vercel preview can enable it.
export function rehearsal() {
  return (
    !process.env.VERCEL &&
    process.env.CIVIC_SYNTHETIC === "1" &&
    process.env.DATABASE_URL ===
      "postgres://fixture:fixture@db.civic.invalid/pilot"
  );
}

export function privateIntakeEnabled() {
  return rehearsal() && process.env.CIVIC_REHEARSE_PRIVATE === "1";
}
