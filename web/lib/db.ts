import type { Choice } from "./stats";

type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

export const PLAYS_PER_DAY = 40;
export const CALLS_PER_PLAY = 60;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TODAY = "date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'";

export type Db = ReturnType<typeof makeDb>;

export function makeDb(query: Query) {
  return {
    /** Returns the new play's ID, or null when today's plays are used up. */
    async startPlay(mode: string): Promise<string | null> {
      const [row] = await query(
        `insert into plays (mode) select $1::text where (select count(*) from plays where created_at >= ${TODAY}) < $2::int returning id`,
        [mode, PLAYS_PER_DAY],
      );
      return (row?.id as string) ?? null;
    },

    /** Spends some of a play's calls. One statement, so calls that arrive together can't both slip through. */
    async countCall(playId: string, weight = 1): Promise<boolean> {
      if (!UUID.test(playId)) return false;
      const rows = await query(
        "update plays set calls = calls + $2::int where id = $1::uuid and calls + $2::int <= $3::int returning id",
        [playId, weight, CALLS_PER_PLAY],
      );
      return rows.length === 1;
    },

    /** Keeps the first choice in each test. */
    async saveChoice(playId: string, { test, shown, target, picked }: Choice & { shown: string[] }): Promise<void> {
      if (!UUID.test(playId)) return;
      await query(
        `insert into choices (play_id, test, shown, target, picked)
         select id, $2::text, $3::jsonb, $4::text, $5::text from plays where id = $1::uuid on conflict (play_id, test) do nothing`,
        [playId, test, JSON.stringify(shown), target, picked],
      );
    },

    async readChoices(): Promise<Choice[]> {
      return (await query("select test, target, picked from choices order by id", [])) as Choice[];
    },
  };
}

/** Stands in while developing. */
export const NO_DB: Db = {
  startPlay: async () => "local",
  countCall: async () => true,
  saveChoice: async (_, choice) => console.log("choice (not saved):", choice.test, choice.target, choice.picked),
  readChoices: async () => [],
};
