import "server-only";
import { neon } from "@neondatabase/serverless";
import { makeDb, NO_DB, type Db } from "./db";
import { makeSarvam } from "./sarvam";

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

let sarvam: ReturnType<typeof makeSarvam> | undefined;
let db: Db | undefined;

/** Reads the settings the first time it's needed, so the site still builds and plays without them. */
export function getSarvam() {
  return (sarvam ??= makeSarvam({
    key: setting("SARVAM_API_KEY"),
    performedModel: setting("TTS_MODEL"),
    fastModel: setting("FAST_TTS_MODEL"),
  }));
}

/** Local games never touch the database, so Manish's own plays don't reach the report or use up the day.
 *  On the public site a missing database throws, so nobody can spend credits without a limit. */
export function getDb(): Db {
  if (process.env.NODE_ENV === "development") return NO_DB;
  if (!db) {
    const sql = neon(setting("DATABASE_URL"));
    db = makeDb((text, params) => sql.query(text, params));
  }
  return db;
}
