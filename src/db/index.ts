import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let database: ReturnType<typeof createDatabase> | null = null;

// A Vercel preview may inherit the live integration's DATABASE_URL.
export function databaseUrl() {
  return process.env.VERCEL_ENV === "preview" ? process.env.CIVIC_PREVIEW_DATABASE_URL : process.env.DATABASE_URL;
}

function createDatabase() {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not configured");
  return drizzle(neon(url), { schema });
}

export function getDb() {
  database ??= createDatabase();
  return database;
}
