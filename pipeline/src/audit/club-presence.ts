/**
 * Time at a club, from Wikipedia season pages. A player's time at a club runs from
 * his signing to his sale, minus loans away. Teammate rule (Dec 13, 2026): two
 * players link when both were in the club's senior squad at the same time.
 * `presence` is the widest reading (for "never together"); `surePresence` is the
 * narrowest (for "surely together"). Day numbers are days since 1970-01-01.
 */
import { DAY, dateRange } from "../spike/dates";
import type { KnownDate } from "./pairs";
import type { Direction } from "./seasons";

/** One dated transfer row for a known player, as saved from a season page. */
export interface ClubRow {
  player: string;
  dir: Direction;
  loan: boolean;
  date: KnownDate | null;
  until?: KnownDate;
}

/** One season page of a club: its transfer rows and the days of its listed matches. */
export interface ClubSeason {
  title: string;
  /** First year of the season ("2013–14" → 2013); null for a calendar-year title. */
  startYear: number | null;
  found: boolean;
  /** First and last day with a listed match (friendlies included). */
  first?: string;
  last?: string;
  rows: ClubRow[];
}

/** A player's stint at one club, in years, as in the player data. */
export interface YearStint {
  from: number;
  to: number | null;
  loan: boolean;
}

/** Inclusive range of days. */
export type Days = [number, number];

const lo = (d: KnownDate) => dateRange(d.date, d.precision)![0];
const hi = (d: KnownDate) => dateRange(d.date, d.precision)![1];
const yearStart = (y: number) => dateRange(`${y}-01-01`, DAY)![0];
const yearEnd = (y: number) => dateRange(`${y}-12-31`, DAY)![0];
const year = (d: KnownDate) => Number(d.date.slice(0, 4));

/** Remove `cut` from each range in `list`. */
export function subtract(list: Days[], cut: Days): Days[] {
  const out: Days[] = [];
  for (const [a, b] of list) {
    if (cut[1] < a || cut[0] > b) {
      out.push([a, b]);
      continue;
    }
    if (cut[0] > a) out.push([a, cut[0] - 1]);
    if (cut[1] < b) out.push([cut[1] + 1, b]);
  }
  return out;
}

/** Ranges sorted and joined where they overlap or touch, so no day counts twice. */
export function merge(list: Days[]): Days[] {
  const out: Days[] = [];
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Days two range lists share. */
export function intersect(a: Days[], b: Days[]): Days[] {
  const out: Days[] = [];
  for (const [a0, a1] of a) {
    for (const [b0, b1] of b) {
      const s = Math.max(a0, b0);
      const e = Math.min(a1, b1);
      if (s <= e) out.push([s, e]);
    }
  }
  return out;
}

/**
 * Widest time a player can have been at the club. Each stint runs from the
 * earliest dated arrival in its first year (else 1 January) to the latest dated
 * departure in its last year (else 31 December, or today if still there). Loans
 * away are cut out only when both ends are day-exact, one day in from each end,
 * so the day a loan starts or ends still counts as at the club.
 */
export function presence(stints: YearStint[], rows: ClubRow[], today: number): Days[] {
  let out: Days[] = [];
  for (const s of stints) {
    const ins = rows.filter((r) => r.dir === "in" && r.date && year(r.date) === s.from);
    const start = ins.length ? Math.min(...ins.map((r) => lo(r.date!))) : yearStart(s.from);
    const ends: number[] = [];
    if (s.to !== null) {
      for (const r of rows) {
        // A loan away is not a departure; the end of a loan here is.
        if (r.dir === "out" && !r.loan && r.date && year(r.date) === s.to) ends.push(hi(r.date));
        if (s.loan && r.dir === "in" && r.loan && r.until && year(r.until) === s.to) {
          ends.push(hi(r.until));
        }
      }
    }
    const end = s.to === null ? today : ends.length ? Math.max(...ends) : yearEnd(s.to);
    if (start <= end) out.push([start, end]);
  }
  for (const r of rows) {
    if (r.dir !== "out" || !r.loan || !r.date || !r.until) continue;
    if (r.date.precision !== DAY || r.until.precision !== DAY) continue;
    const away: Days = [lo(r.date) + 1, hi(r.until) - 1];
    if (away[0] <= away[1]) out = subtract(out, away);
  }
  return out;
}

/**
 * Off-season gaps of a club: between the last listed match of one season and the
 * first of the next, kept inside 31 May to 1 August of that summer. Only for two
 * found, back-to-back split seasons that both list matches; anything else gives
 * no gap, so every day counts.
 */
export function offSeasons(seasons: ClubSeason[]): Days[] {
  const split = seasons
    .filter((s) => s.found && s.startYear !== null && s.first && s.last)
    .sort((a, b) => a.startYear! - b.startYear!);
  const out: Days[] = [];
  for (let i = 0; i + 1 < split.length; i++) {
    const a = split[i]!;
    const b = split[i + 1]!;
    if (b.startYear !== a.startYear! + 1) continue;
    const y = b.startYear!;
    const from =
      Math.max(lo({ date: a.last!, precision: DAY }), dateRange(`${y}-05-31`, DAY)![0]) + 1;
    const to =
      Math.min(lo({ date: b.first!, precision: DAY }), dateRange(`${y}-08-01`, DAY)![0]) - 1;
    if (from <= to) out.push([from, to]);
  }
  return out;
}

/** True when the two players' times at the club never meet outside off-seasons. */
export function neverTogether(a: Days[], b: Days[], off: Days[]): boolean {
  let shared = intersect(a, b);
  for (const gap of off) shared = subtract(shared, gap);
  return shared.length === 0;
}

/** A loan away from the club, as in the player's own career list (years only). */
export interface LoanAway {
  from: number;
  to: number | null;
}

/** 30 June ending the season a day falls in (July starts a new season). */
function seasonEnd(dayNumber: number): number {
  const iso = new Date(dayNumber * 86_400_000).toISOString();
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return dateRange(`${m >= 7 ? y + 1 : y}-06-30`, DAY)![0];
}

/**
 * Narrowest time a player was surely at the club. Each stint runs from the
 * latest dated arrival in its first year (else 31 December of that year) to the
 * earliest dated departure in its last year (else 1 January). Every loan away is
 * cut out at its widest: dated loans from the start day to the end day (or, with
 * no end day, to the end of the matching career-list loan, else to the end of that
 * season); career-list loans are cut whole, from their first dated day (else
 * 1 January) to their last (else 31 December).
 */
export function surePresence(
  stints: YearStint[],
  rows: ClubRow[],
  loans: LoanAway[],
  today: number,
): Days[] {
  let out: Days[] = [];
  for (const s of stints) {
    const ins = rows.filter((r) => r.dir === "in" && r.date && year(r.date) === s.from);
    const start = ins.length ? Math.max(...ins.map((r) => hi(r.date!))) : yearEnd(s.from);
    const ends: number[] = [];
    if (s.to !== null) {
      for (const r of rows) {
        if (r.dir === "out" && !r.loan && r.date && year(r.date) === s.to) ends.push(lo(r.date));
        if (s.loan && r.dir === "in" && r.loan && r.until && year(r.until) === s.to) {
          ends.push(lo(r.until));
        }
      }
    }
    const end = s.to === null ? today : ends.length ? Math.min(...ends) : yearStart(s.to);
    if (start <= end) out.push([start, end]);
  }
  const dated = rows.filter((r) => r.dir === "out" && r.loan && r.date);
  for (const r of dated) {
    const from = lo(r.date!);
    const match = loans.find((l) => l.from === year(r.date!));
    const to = r.until ? hi(r.until) : match ? yearEnd(match.to ?? year(r.date!)) : seasonEnd(from);
    out = subtract(out, [from, Math.max(from, to)]);
  }
  // Each career-list loan is cut whole: from its dated start in its first year
  // (else 1 January) to its dated end in its last year (else 31 December), so a
  // dated row for one part of a long or extended loan never leaves the rest in.
  for (const l of loans) {
    const last = l.to ?? year({ date: new Date(today * 86_400_000).toISOString(), precision: DAY });
    const starts = dated.filter((r) => year(r.date!) === l.from).map((r) => lo(r.date!));
    const ends = dated.filter((r) => r.until && year(r.until) === last).map((r) => hi(r.until!));
    const from = starts.length ? Math.min(...starts) : yearStart(l.from);
    const to = l.to === null ? today : ends.length ? Math.max(...ends) : yearEnd(last);
    out = subtract(out, [from, Math.max(from, to)]);
  }
  return out;
}

export type Together = "linked" | "not linked" | "unsure";

/** Fewest days two players must surely share at a club to count as teammates. */
export const MIN_SHARED_DAYS = 7;

/**
 * Linked if surely at the club together for at least a week (a same-day swap,
 * one arriving as the other leaves, does not count); not linked if never possibly.
 */
export function together(sureA: Days[], sureB: Days[], wideA: Days[], wideB: Days[]): Together {
  const shared = intersect(merge(sureA), merge(sureB)).reduce((n, [s, e]) => n + e - s + 1, 0);
  if (shared >= MIN_SHARED_DAYS) return "linked";
  if (!intersect(wideA, wideB).length) return "not linked";
  return "unsure";
}
