export type Choice = { test: "whisper" | "grief"; target: string; picked: string };
export type Row = { name: string; right: number; total: number; low: number; high: number; mistakenFor: Record<string, number> };

/** The range the true rate probably lies in, 95% of the time (Wilson score interval). */
export function wilson(right: number, total: number): [low: number, high: number] {
  if (total === 0) return [0, 1];
  const z = 1.96, p = right / total, zz = (z * z) / total;
  const middle = p + zz / 2, spread = z * Math.sqrt((p * (1 - p)) / total + zz / (4 * total));
  return [(middle - spread) / (1 + zz), (middle + spread) / (1 + zz)];
}

/** How often each clip was recognised, and what players took it for when it wasn't. */
export function summarise(choices: Choice[], test: Choice["test"]): Row[] {
  const rows = new Map<string, Row>();
  for (const { target, picked } of choices.filter(c => c.test === test)) {
    const row = rows.get(target) ?? { name: target, right: 0, total: 0, low: 0, high: 1, mistakenFor: {} };
    rows.set(target, row);
    row.total++;
    if (picked === target) row.right++;
    else row.mistakenFor[picked] = (row.mistakenFor[picked] ?? 0) + 1;
  }
  for (const row of rows.values()) [row.low, row.high] = wilson(row.right, row.total);
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
