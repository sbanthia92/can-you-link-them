/**
 * Two careers on one time axis, for the check after "Check my link". The data knows
 * seasons, not dates: a season at two clubs is cut in equal parts, the club the
 * player came from first.
 */
import { seasonsLabel, type LinkResult, type Pack } from "@cylt/engine";

/** A stretch of time; 2015.5 is halfway through 2015-16. */
export type Span = [from: number, to: number];
/** An unbroken stretch at one club. */
export interface Run {
  club: string;
  span: Span;
}

/**
 * A player's clubs in order. In the `whole` seasons only that club counts, for the rare
 * link where both changed clubs that season and the parts would miss each other.
 */
export function careerOf(
  pack: Pack,
  id: string,
  whole?: { club: string; seasons: number[] },
): Run[] {
  const i = pack.index.get(id);
  const bySeason = new Map<number, string[]>();
  for (const k of (i !== undefined && pack.squadsOf?.[i]) || []) {
    const { club, season } = pack.squads![k]!;
    bySeason.set(season, [...(bySeason.get(season) ?? []), pack.clubs[club]!]);
  }
  for (const s of whole?.seasons ?? []) bySeason.set(s, [whole!.club]);
  const runs: Run[] = [];
  for (const [season, clubs] of [...bySeason].sort((a, b) => a[0] - b[0])) {
    const before = bySeason.get(season - 1) ?? [];
    const after = bySeason.get(season + 1) ?? [];
    const rank = (c: string) => (before.includes(c) ? -2 : 0) + (after.includes(c) ? 1 : 0);
    const order = [...clubs].sort((a, b) => rank(a) - rank(b));
    order.forEach((club, n) => {
      const span: Span = [season + n / order.length, season + (n + 1) / order.length];
      const last = runs[runs.length - 1];
      if (last?.club === club && last.span[1] === span[0]) last.span[1] = span[1];
      else runs.push({ club, span });
    });
  }
  return runs;
}

/** Every stretch both spent at `club`, in order. */
export function sharedSpans(a: Run[], b: Run[], club: string): Span[] {
  const spans: Span[] = [];
  for (const x of a)
    for (const y of b) {
      const from = Math.max(x.span[0], y.span[0]);
      const to = Math.min(x.span[1], y.span[1]);
      if (x.club === club && y.club === club && to > from) spans.push([from, to]);
    }
  return spans.sort((p, q) => p[0] - q[0]);
}

/** One pair in the check. Times are in seconds from the start of the show. */
export interface Step {
  from: string;
  to: string;
  /** Null for the broken link. */
  link: { club: string; seasons: string } | null;
  careers: [Run[], Run[]];
  /** The time they shared; for a broken link, the last season they could have. */
  windows: Span[];
  /** The season the search starts at, and the time it ends at. */
  scrollFrom: number;
  scrollTo: number;
  at: number;
  /** From `at` until the window closes, and until the next pair. */
  match: number;
  length: number;
}

/** How long the closed window is held before it fills with the club's colour. */
export const HOLD = 0.5;

/** The whole check: each pair up to the first broken link. */
export function planCheck(pack: Pack, asked: LinkResult[]): { steps: Step[]; end: number } {
  const bad = asked.findIndex((l) => !l.link);
  const first = pack.squads?.[0]?.season ?? 0;
  const steps: Step[] = [];
  let at = 0.15;
  for (const { from, to, link } of bad < 0 ? asked : asked.slice(0, bad + 1)) {
    let careers: Step["careers"] = [careerOf(pack, from), careerOf(pack, to)];
    let windows: Span[] = [];
    if (link) {
      const seasons = link.seasons ?? [link.season];
      windows = sharedSpans(...careers, link.club);
      const missed = seasons.filter((s) => !windows.some(([a, b]) => a < s + 1 && b > s));
      if (missed.length) {
        const whole = { club: link.club, seasons: missed };
        careers = [careerOf(pack, from, whole), careerOf(pack, to, whole)];
        windows = sharedSpans(...careers, link.club);
      }
    } else {
      const ends = careers.map((c) => Math.ceil(c[c.length - 1]?.span[1] ?? first + 1) - 1);
      const end = Math.min(...ends);
      windows = [[end, end + 1]];
    }
    const hit = windows[0]![0];
    // A good link: 3 seasons before it, unless neither was playing yet. A broken one: from
    // the first season both were.
    const starts = careers.map((c) => Math.floor(c[0]?.span[0] ?? hit));
    const scrollFrom = link
      ? Math.max(Math.floor(hit) - 3, Math.min(...starts))
      : Math.min(Math.max(...starts), hit);
    const match = 1.6 + Math.min(1.3, (hit - scrollFrom) * 0.14);
    const length = match + HOLD + 1.6;
    steps.push({
      from,
      to,
      link: link && { club: link.club, seasons: seasonsLabel(link.seasons ?? [link.season]) },
      careers,
      windows,
      scrollFrom,
      scrollTo: (hit + windows[windows.length - 1]![1]) / 2,
      at,
      match,
      length,
    });
    at += length;
  }
  return { steps, end: at };
}
