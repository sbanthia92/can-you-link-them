/**
 * A club's appearances worked out from its matches, for the few clubs whose
 * season player list is empty in API-Football (Estrela da Amadora, 2023-24 on).
 * Pure part: season-run.ts does the fetching.
 */
import type { SeasonStat } from "./season";

/** One match with its players, from /fixtures?ids=. */
export interface MatchRow {
  league: { id: number; name: string; season: number };
  players?: {
    team: { id: number };
    players: {
      player: { id: number };
      statistics: { games: { minutes: number | null; position?: string | null } }[];
    }[];
  }[];
}

/** API-Football's short positions in matches, as in its season lists. */
const POSITION: Record<string, string> = {
  G: "Goalkeeper",
  D: "Defender",
  M: "Midfielder",
  F: "Attacker",
};

/**
 * Player id → the same statistics lines a season list has, one per match played.
 * Only players with minutes on the pitch are in; an unused substitute isn't.
 */
export function statsFromMatches(
  matches: MatchRow[],
  team: number,
  season: number,
): Map<number, SeasonStat[]> {
  const out = new Map<number, SeasonStat[]>();
  for (const m of matches)
    for (const side of m.players ?? []) {
      if (side.team.id !== team) continue;
      for (const p of side.players) {
        const games = p.statistics.find((s) => (s.games.minutes ?? 0) > 0)?.games;
        if (!games) continue;
        const line: SeasonStat = {
          team: { id: team },
          league: { id: m.league.id, name: m.league.name, season: m.league.season ?? season },
          games: { appearences: 1, position: POSITION[games.position ?? ""] ?? null },
        };
        out.set(p.player.id, [...(out.get(p.player.id) ?? []), line]);
      }
    }
  return out;
}
