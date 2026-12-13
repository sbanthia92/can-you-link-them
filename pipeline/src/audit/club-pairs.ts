/**
 * Unsure pairs per club, for the club season-page check. Pure functions over the
 * pair data in raw/links.json.gz and raw/matchday-verdicts.json.gz.
 */
import type { YearStint } from "./club-presence";

/** A player as stored in raw/links.json.gz. */
export interface PackPlayer {
  id: string;
  name: string;
  clubs: { club: string; name: string; from: number; to: number | null; loan: boolean }[];
}

/** Stints of one player at one club. */
export function stintsAt(p: PackPlayer, club: string): YearStint[] {
  return p.clubs
    .filter((c) => c.club === club)
    .map((c) => ({ from: c.from, to: c.to, loan: c.loan }));
}

/** Clubs where two players' year ranges meet (the clubs a link could come from). */
export function sharedClubs(a: PackPlayer, b: PackPlayer, nowYear: number): string[] {
  const out = new Set<string>();
  for (const x of a.clubs) {
    for (const y of b.clubs) {
      if (x.club !== y.club) continue;
      if (Math.max(x.from, y.from) <= Math.min(x.to ?? nowYear, y.to ?? nowYear)) out.add(x.club);
    }
  }
  return [...out];
}

/** Season start years a club's pages must cover for these pairs (one year either side). */
export function yearsNeeded(
  pairs: [PackPlayer, PackPlayer][],
  club: string,
  nowYear: number,
): number[] {
  const years = new Set<number>();
  for (const [a, b] of pairs) {
    for (const x of stintsAt(a, club)) {
      for (const y of stintsAt(b, club)) {
        const from = Math.max(x.from, y.from);
        const to = Math.min(x.to ?? nowYear, y.to ?? nowYear);
        for (let yr = from - 1; yr <= to; yr++) years.add(yr);
      }
    }
  }
  return [...years].sort((p, q) => p - q);
}
