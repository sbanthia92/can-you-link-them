/** Comparing API-Football lists with FootballSquads pages. Pure functions, no network. */
import { friendly } from "../apifootball/season";
import type { SeasonStat } from "../apifootball/season";
import { plain } from "./gaps";

export interface FsRow {
  name: string;
  /** "1985-03-04" */
  born: string | null;
  /** Listed under "no longer at this club". */
  left: boolean;
}

/** "04-03-85" → "1985-03-04" (years up to 20 are 20xx: no one here was born before 1921). */
export function isoBirth(d: string): string | null {
  const m = /^(\d\d)-(\d\d)-(\d\d)$/.exec(d.trim());
  return m ? `${Number(m[3]) > 20 ? 19 : 20}${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Every player row on a FootballSquads club page. */
export function fsRows(page: string): FsRow[] {
  const cut = page.search(/no longer at this club/i);
  const out: FsRow[] = [];
  for (const m of page.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) =>
      c[1]!
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim(),
    );
    const name = cells[1];
    if (cells.length < 6 || !name || name === "Name") continue;
    const born = cells.map(isoBirth).find((b) => b) ?? null;
    out.push({ name, born, left: cut !== -1 && m.index > cut });
  }
  return out;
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

/** Same birth date, or same last name when a birth date is missing or differs. */
export const samePerson = (f: FsRow, a: ApiPlayer): boolean =>
  (!!f.born && f.born === a.born) || lastWord(f.name) === lastWord(a.name);

export interface Compared {
  /** On both, and the API says he played. */
  played: string[];
  /** On both, but the API shows no appearance. */
  unused: string[];
  /** On FootballSquads only: a possible hole in the API. */
  missing: string[];
}
export function compare(fs: FsRow[], api: ApiPlayer[]): Compared {
  const out: Compared = { played: [], unused: [], missing: [] };
  for (const f of fs) {
    const hit = api.filter((a) => samePerson(f, a));
    (!hit.length ? out.missing : hit.some((a) => a.played) ? out.played : out.unused).push(
      f.left ? `${f.name} (left)` : f.name,
    );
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
