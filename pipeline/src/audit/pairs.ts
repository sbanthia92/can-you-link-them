/**
 * Teammate pairs among audited players, from Wikipedia senior career rows. Pure functions.
 * Infobox years are calendar years, so two stints that only share one year
 * ("touch") may or may not have overlapped.
 */
import type { Span } from "../spike/dates";
import { YEAR, dateRange } from "../spike/dates";
import { YOUTH_NAME } from "./compare";
import type { AuditPage } from "./fetch/fetch";
import { parseYears } from "./parse";

export interface WikiStint {
  player: string;
  clubQid: string;
  clubTitle: string;
  startYear: number;
  /** null = still at the club. */
  endYear: number | null;
  loan: boolean;
}

export type PairKind = "full" | "touch" | "none";

export interface TouchPair {
  a: WikiStint;
  b: WikiStint;
  /** The one calendar year both stints include. */
  year: number;
}

/** Senior club stints from audit pages (youth, B and unlinked rows dropped). */
export function wikiStints(pages: AuditPage[]): WikiStint[] {
  const out: WikiStint[] = [];
  for (const page of pages) {
    for (const r of page.rows) {
      const years = parseYears(r.years);
      if (!years || !r.clubQid || !r.clubTitle || YOUTH_NAME.test(r.clubText)) continue;
      out.push({
        player: page.player,
        clubQid: r.clubQid,
        clubTitle: r.clubTitle,
        startYear: years[0],
        endYear: years[1],
        loan: r.loan,
      });
    }
  }
  return out;
}

/**
 * full: they share a whole calendar year boundary, so they overlap whatever the months.
 * touch: they share exactly one calendar year; overlap is possible, not proven.
 * none: no shared year.
 */
export function pairKind(a: WikiStint, b: WikiStint, nowYear: number): PairKind {
  const from = Math.max(a.startYear, b.startYear);
  const to = Math.min(a.endYear ?? nowYear, b.endYear ?? nowYear);
  if (from < to) return "full";
  if (from === to) return "touch";
  return "none";
}

const RANK: Record<PairKind, number> = { none: 0, touch: 1, full: 2 };

/**
 * Best kind per player pair over all shared clubs. Touch pairs keep every
 * touching stint pair, since any one of them could prove the link.
 */
export function classifyPairs(
  stints: WikiStint[],
  nowYear: number,
): { kinds: Map<string, PairKind>; touches: Map<string, TouchPair[]> } {
  const byClub = new Map<string, WikiStint[]>();
  for (const s of stints) byClub.set(s.clubQid, [...(byClub.get(s.clubQid) ?? []), s]);
  const kinds = new Map<string, PairKind>();
  const touches = new Map<string, TouchPair[]>();
  for (const group of byClub.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        if (a.player === b.player) continue;
        const key = pairKey(a.player, b.player);
        const kind = pairKind(a, b, nowYear);
        const prev = kinds.get(key);
        if (!prev || RANK[kind] > RANK[prev]) kinds.set(key, kind);
        if (kind === "touch") {
          const year = Math.max(a.startYear, b.startYear);
          touches.set(key, [...(touches.get(key) ?? []), { a, b, year }]);
        }
      }
    }
  }
  for (const [key, kind] of kinds) if (kind !== "touch") touches.delete(key);
  return { kinds, touches };
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** A date we know for one end of a stint: ISO date plus precision (10 month, 11 day). */
export interface KnownDate {
  date: string;
  precision: number;
}

/** Year-wide span, narrowed at either end where a dated transfer is known. */
export function stintSpan(s: WikiStint, nowYear: number, start?: KnownDate, end?: KnownDate): Span {
  const a = start
    ? dateRange(start.date, start.precision)!
    : dateRange(`${s.startYear}-01-01`, YEAR)!;
  const b = end
    ? dateRange(end.date, end.precision)!
    : dateRange(`${s.endYear ?? nowYear}-01-01`, YEAR)!;
  return {
    startLo: a[0],
    startHi: a[1],
    endLo: b[0],
    endHi: b[1],
    precision: Math.min(start?.precision ?? YEAR, end?.precision ?? YEAR),
  };
}
