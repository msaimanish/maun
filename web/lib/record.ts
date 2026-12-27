import type { Mode, State } from "./game";

/** How many torches he put out between these two moments. Losing the last one starts that part again with one lit. */
export function putOut(was: State, now: State): number {
  if (was === now) return 0;
  return now.torches < was.torches || now.restarted ? 1 : 0;
}

/** The fewest torches he ever put out in a whole night. */
export type Best = Partial<Record<Exclude<Mode, "quick">, number>>;

const torches = (n: number) => (n === 1 ? "one torch" : `${n} torches`);
/** How the night went. `best` is the record from before it, if there is one. */
export function sayRecord(lost: number, best: number | undefined): string {
  if (!lost) return "He couldn't put out a single torch.";
  const said = `He put out ${torches(lost)}`;
  if (best === undefined) return `${said}.`;
  if (lost < best) return `${said}. That's your best night yet.`;
  return lost === best ? `${said}, the same as your best night.` : `${said}. On your best night it was ${best || "none"}.`;
}

const KEY = "maun-record", NIGHTS = ["full", "second"] as const;
type Box = Pick<Storage, "getItem" | "setItem">;

/** Kept in the browser, like the chapters. Nothing is sent, and it works without storage. */
export function recordStore(box: () => Box) {
  let now: Best | null = null;
  const get = (): Best => {
    if (now) return now;
    let was: Record<string, unknown> = {};
    try {
      was = JSON.parse(box().getItem(KEY) ?? "{}") ?? {};
    } catch {}
    return (now = Object.fromEntries(NIGHTS.filter(n => Number.isInteger(was[n]) && (was[n] as number) >= 0).map(n => [n, was[n]])));
  };
  return {
    get,
    /** Call when a whole night has been won. */
    add(night: (typeof NIGHTS)[number], lost: number) {
      now = { ...get(), [night]: Math.min(lost, get()[night] ?? Infinity) };
      try {
        box().setItem(KEY, JSON.stringify(now));
      } catch {}
    },
  };
}
export const record = recordStore(() => localStorage);
