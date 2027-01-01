/** Pairing FootballSquads squads with API-Football clubs by the players they share. */
import type { ApiPlayer, Compared, Ours } from "./compare";
import { compare } from "./compare";

/** At least this many of a squad must be on the API's list for it to be the same club. */
export const SAME_CLUB = 6;

/** The club sharing the most players with our squad, or null when none shares enough. */
export function bestClub<T extends { players: ApiPlayer[] }>(squad: Ours[], clubs: T[]): T | null {
  let best: T | null = null;
  let most = SAME_CLUB - 1;
  for (const c of clubs) {
    const born = new Set(c.players.map((p) => p.born));
    const n = squad.filter((p) => born.has(p.born)).length;
    if (n > most) [best, most] = [c, n];
  }
  return best;
}

/** One line: how our squad compares with the API's list. */
export function line(label: string, squad: Ours[], players: ApiPlayer[]): string {
  const c: Compared = compare(squad, players);
  const names = (n: string[]) => (n.length ? ` (${n.join("; ")})` : "");
  return (
    `${label}: API has ${players.filter((p) => p.played).length} who played; ` +
    `of our ${squad.length}: played ${c.played.length}, no games ${c.unused.length}, ` +
    `not in API ${c.missing.length}${names(c.missing)}`
  );
}
