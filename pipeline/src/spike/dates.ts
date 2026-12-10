/** Date ranges with precision, and overlap checks between stints. Spike code. */

export const YEAR = 9;
export const MONTH = 10;
export const DAY = 11;

const DAY_MS = 86_400_000;

/** Earliest and latest day (as day numbers) a date with this precision can mean. */
export function dateRange(date: string, precision: number): [number, number] | null {
  const m = date.match(/^(-?\d{4})-(\d{2})-(\d{2})/);
  if (!m || precision < YEAR) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const day = (yy: number, mm: number, dd: number) => Date.UTC(yy, mm - 1, dd) / DAY_MS;
  if (precision === YEAR) return [day(y, 1, 1), day(y + 1, 1, 1) - 1];
  if (precision === MONTH) return [day(y, mo, 1), day(y, mo + 1, 1) - 1];
  return [day(y, mo, d), day(y, mo, d)];
}

export function yearOf(dayNumber: number): number {
  return new Date(dayNumber * DAY_MS).getUTCFullYear();
}

/** A stint at one team, with each end known only within a range of days. */
export interface Span {
  startLo: number;
  startHi: number;
  endLo: number;
  endHi: number;
  /** Lowest precision of its two dates (9 year, 10 month, 11 day). */
  precision: number;
}

export type Overlap = "none" | "possible" | "certain";

/**
 * "certain": the two stints overlap whatever the exact dates are.
 * "possible": they overlap for some reading of the dates (e.g. same year only).
 */
export function overlap(a: Span, b: Span): Overlap {
  if (Math.max(a.startHi, b.startHi) < Math.min(a.endLo, b.endLo)) return "certain";
  if (Math.max(a.startLo, b.startLo) <= Math.min(a.endHi, b.endHi)) return "possible";
  return "none";
}

/** Link rules compared in the spike. */
export type Rule = "day" | "month" | "certain";

/**
 * Is this pair a sure link under the rule?
 * - day: both stints have day-exact dates and overlap (the plan's wording).
 * - month: both have at least month precision and certainly overlap.
 * - certain: the overlap is guaranteed at any precision.
 */
export function isSure(a: Span, b: Span, rule: Rule): boolean {
  const o = overlap(a, b);
  if (o !== "certain") return false;
  if (rule === "day") return a.precision >= DAY && b.precision >= DAY;
  if (rule === "month") return a.precision >= MONTH && b.precision >= MONTH;
  return true;
}

/** Years shared by two stints, for display, e.g. [2015, 2017]. */
export function overlapYears(a: Span, b: Span): [number, number] {
  const from = Math.max(a.startLo, b.startLo);
  const to = Math.min(a.endHi, b.endHi);
  return [yearOf(from), yearOf(Math.max(from, to))];
}
