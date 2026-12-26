import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { CALLS_PER_PLAY, makeDb, PLAYS_PER_DAY } from "../lib/db";

let pg: PGlite;
let db: ReturnType<typeof makeDb>;
// Starting a database takes seconds on a busy computer, so all the tests share one and empty it between them.
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  db = makeDb(async (text, params) => (await pg.query(text, params)).rows as Record<string, unknown>[]);
}, 60_000);
beforeEach(async () => { await pg.exec("truncate plays, choices restart identity cascade"); });
const whisper = { test: "whisper" as const, shown: ["word_0", "word_1"], target: "word_0", picked: "word_1" };
const NOBODY = "00000000-0000-4000-8000-000000000000";

test("plays stop at the daily limit and start again after midnight in India", async () => {
  await pg.query("insert into plays (mode) select 'full' from generate_series(1, $1)", [PLAYS_PER_DAY - 1]);
  expect(await db.startPlay("full")).toMatch(/^[0-9a-f-]{36}$/);
  expect(await db.startPlay("full")).toBeNull();
  // the last second of yesterday in India
  await pg.exec("update plays set created_at = (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') - interval '1 second'");
  expect(await db.startPlay("full")).not.toBeNull();
  // the first second of today in India
  await pg.exec("update plays set created_at = (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') + interval '1 second'");
  expect(await db.startPlay("full")).toBeNull();
});
test("a play's calls run out, even when they arrive together", async () => {
  const id = (await db.startPlay("full"))!;
  const all = await Promise.all(Array.from({ length: CALLS_PER_PLAY + 5 }, () => db.countCall(id)));
  expect(all.filter(Boolean)).toHaveLength(CALLS_PER_PLAY);
  expect(await db.countCall(id)).toBe(false);
});
test("long clips use up more of the limit and can't go over it", async () => {
  const id = (await db.startPlay("full"))!;
  await pg.query("update plays set calls = $1", [CALLS_PER_PLAY - 2]);
  expect(await db.countCall(id, 3)).toBe(false);
  expect(await db.countCall(id, 2)).toBe(true);
  expect(await db.countCall(id)).toBe(false);
});
test("calls without a real play are refused", async () => {
  for (const id of ["", "p", NOBODY, "'; drop table plays; --"]) expect(await db.countCall(id), id).toBe(false);
});
test("only the first choice in each test is kept", async () => {
  const id = (await db.startPlay("full"))!;
  await db.saveChoice(id, whisper);
  await db.saveChoice(id, { ...whisper, picked: "word_0" });
  await db.saveChoice(id, { test: "grief", shown: ["a", "b", "c"], target: "a", picked: "a" });
  expect(await db.readChoices()).toEqual([
    { test: "whisper", target: "word_0", picked: "word_1" }, { test: "grief", target: "a", picked: "a" },
  ]);
  const { rows } = await pg.query("select shown from choices order by id");
  expect(rows[0]).toEqual({ shown: ["word_0", "word_1"] });
});
test("choices without a real play are not saved", async () => {
  for (const id of ["", NOBODY]) await db.saveChoice(id, whisper);
  expect(await db.readChoices()).toEqual([]);
});
