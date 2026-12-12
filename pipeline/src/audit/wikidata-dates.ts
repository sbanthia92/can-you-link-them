/**
 * Exact join and leave dates from Wikidata (month or day precision) for the
 * Wikipedia club spells, keyed like the season-page transfers. Pure functions.
 */
import { DAY, MONTH } from "../spike/dates";
import type { RawStint, RawTeam } from "../wikidata/raw";
import type { WikiStint } from "./pairs";
import type { PlayerTransfers } from "./seasons";

const year = (d: string) => Number(d.slice(0, 4));

/**
 * For each Wikipedia spell, take a Wikidata start (end) date at the same club,
 * in the same year, with month or day precision. Renamed clubs count as the same.
 */
export function wikidataDates(
  spells: WikiStint[],
  raw: RawStint[],
  teams: Map<string, RawTeam>,
): Map<string, PlayerTransfers> {
  const byPlayer = new Map<string, RawStint[]>();
  for (const s of raw) byPlayer.set(s.player, [...(byPlayer.get(s.player) ?? []), s]);
  const same = (a: string, b: string) => {
    if (a === b) return true;
    const t = teams.get(a);
    return !!t && (t.replaces.includes(b) || t.replacedBy.includes(b));
  };
  const out = new Map<string, PlayerTransfers>();
  for (const sp of spells) {
    const key = `${sp.player}|${sp.clubQid}`;
    for (const r of byPlayer.get(sp.player) ?? []) {
      if (!same(r.team, sp.clubQid)) continue;
      const t = out.get(key) ?? { in: [], out: [] };
      const exact = (p: number | null) => p === DAY || p === MONTH;
      if (r.start && exact(r.startPrecision) && year(r.start) === sp.startYear) {
        const date = { date: r.start.slice(0, 10), precision: r.startPrecision! };
        if (!t.in.some((d) => d.date === date.date)) t.in.push(date);
      }
      if (r.end && exact(r.endPrecision) && sp.endYear !== null && year(r.end) === sp.endYear) {
        const date = { date: r.end.slice(0, 10), precision: r.endPrecision! };
        if (!t.out.some((d) => d.date === date.date)) t.out.push(date);
      }
      if (t.in.length || t.out.length) out.set(key, t);
    }
  }
  return out;
}

/** Merge date sources; duplicates (same date) are kept once. */
export function mergeTransfers(
  ...sources: Map<string, PlayerTransfers>[]
): Map<string, PlayerTransfers> {
  const out = new Map<string, PlayerTransfers>();
  for (const src of sources) {
    for (const [key, t] of src) {
      const m = out.get(key) ?? { in: [], out: [] };
      for (const dir of ["in", "out"] as const) {
        for (const d of t[dir]) if (!m[dir].some((x) => x.date === d.date)) m[dir].push(d);
      }
      out.set(key, m);
    }
  }
  return out;
}
