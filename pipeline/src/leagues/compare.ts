/** Comparing API-Football lists with FootballSquads squads. Pure functions, no network. */
import { friendly } from "../apifootball/season";
import type { SeasonStat } from "../apifootball/season";
import { plain } from "./gaps";

/** One of our players in a FootballSquads squad (matched by birth date and name beforehand). */
export interface Ours {
  name: string;
  /** "1985-03-04" */
  born: string;
}

export interface ApiPlayer {
  name: string;
  born: string | null;
  played: boolean;
}

const lastWord = (s: string) =>
  plain(s)
    .replace(/[^a-z ]/g, " ")
    .trim()
    .split(/\s+/)
    .pop()!;

/** Same birth date or same last name: loose on purpose, so "missing" means really not there. */
export const samePerson = (f: Ours, a: ApiPlayer): boolean =>
  f.born === a.born || lastWord(f.name) === lastWord(a.name);

export interface Compared {
  /** On both, and the API says he played. */
  played: string[];
  /** On both, but the API shows no appearance. */
  unused: string[];
  /** On FootballSquads only: a possible hole in the API. */
  missing: string[];
}
export function compare(fs: Ours[], api: ApiPlayer[]): Compared {
  const out: Compared = { played: [], unused: [], missing: [] };
  for (const f of fs) {
    const hit = api.filter((a) => samePerson(f, a));
    (!hit.length ? out.missing : hit.some((a) => a.played) ? out.played : out.unused).push(f.name);
  }
  return out;
}

/** The competitions a club's appearances are filed under, with how many players each. */
export function competitions(
  rows: { statistics?: SeasonStat[] }[],
  teamId: number,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const st of rows.flatMap((r) => r.statistics ?? [])) {
    if (st.team?.id !== teamId || friendly(st) || !st.games?.appearences) continue;
    const k = `${st.league?.name ?? "?"} [${st.league?.id ?? "no id"}]`;
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

/** One match with line-ups, from /fixtures?ids=. */
export interface MatchRow {
  league: { name: string };
  players?: {
    team: { id: number };
    players: {
      player: { id: number; name: string };
      statistics: { games: { minutes: number | null } }[];
    }[];
  }[];
}
/** Who got on the pitch for this club, over all its matches (friendlies left out). */
export function playedInMatches(matches: MatchRow[], teamId: number) {
  const names = new Map<number, string>();
  let withPlayers = 0;
  const real = matches.filter((m) => !/friendl/i.test(m.league.name));
  for (const m of real) {
    const on = (m.players ?? [])
      .filter((t) => t.team.id === teamId)
      .flatMap((t) => t.players)
      .filter((p) => p.statistics.some((s) => (s.games.minutes ?? 0) > 0));
    if (on.length >= 11) withPlayers++;
    for (const p of on) names.set(p.player.id, p.player.name);
  }
  return { matches: real.length, withPlayers, names: [...names.values()] };
}
