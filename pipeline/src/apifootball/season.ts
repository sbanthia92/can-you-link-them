/**
 * Same club, same season rule (Dec 13, 2026), pure parts. Two players are
 * teammates when both are in one club's season squad list (API-Football,
 * top 5 leagues, 2005-06 onward, a club counted only in its top-flight seasons).
 */
import type { AfProfile } from "./names";
import { normName, pickProfile } from "./names";

/** Top 5 leagues by API-Football id. */
export const TOP5 = {
  39: "Premier League",
  140: "La Liga",
  135: "Serie A",
  78: "Bundesliga",
  61: "Ligue 1",
} as const;
/** API-Football season player lists start in 2010-11. */
export const FIRST_SEASON = 2010;

/** One club's squad list for one season (season = start year: 2006 is 2006-07). */
export interface SeasonSquad {
  teamId: number;
  season: number;
  players: AfProfile[];
}

/** One competition line of a player's season statistics (API-Football /players). */
export interface SeasonStat {
  team?: { id: number } | null;
  games?: { appearences?: number | null } | null;
}

/** Appearances for this team that season, over every competition listed. */
export function appearances(stats: SeasonStat[] | undefined, teamId: number): number {
  return (stats ?? [])
    .filter((st) => st.team?.id === teamId)
    .reduce((n, st) => n + (st.games?.appearences ?? 0), 0);
}

export interface OurPlayer {
  id: string;
  name: string;
  birth: string;
}

/** Name words of 3+ letters; a short-only name like "Jô" keeps its short words. */
const words = (s: string) => {
  const all = normName(s).split(" ").filter(Boolean);
  const long = all.filter((w) => w.length >= 3);
  return long.length ? long : all;
};
const theirWords = (af: AfProfile) =>
  new Set([af.name, af.firstname ?? "", af.lastname ?? ""].flatMap((n) => normName(n).split(" ")));

/**
 * True when an API profile fits our name well enough: our last name word is in
 * theirs, or two of our words are. One shared first name ("Manuel") is not enough.
 */
export function namesMeet(af: AfProfile, ours: string): boolean {
  const t = theirWords(af);
  const w = words(ours);
  const hit = w.filter((x) => t.has(x)).length;
  return t.has(w[w.length - 1]!) || hit >= 2 || (hit === w.length && hit > 0);
}

/** True when every word of our name is somewhere in the API profile's names. */
export function namesCover(af: AfProfile, ours: string): boolean {
  const t = theirWords(af);
  return words(ours).every((w) => t.has(w));
}

/** "1985-10-24" → "1985-24-10" (some sources swap day and month); null when not a valid swap. */
export function swapDayMonth(d: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (!m || m[2] === m[3] || Number(m[3]) > 12) return null;
  return `${m[1]}-${m[3]}-${m[2]}`;
}

/**
 * Our players found in the squad lists. Tries, in order: same birth day and a
 * shared name word; day and month swapped and a shared name word; same birth
 * year and every word of our name. If two of ours claim one API player, the
 * exact birth day wins, then the better name fit; a tie gives him to nobody.
 * Returns our id → API id, and our id → "team|season" keys.
 */
export function memberships(
  squads: SeasonSquad[],
  ours: OurPlayer[],
): { apiId: Map<string, number>; seasons: Map<string, Set<string>> } {
  const byBirth = new Map<string, AfProfile[]>();
  const byYear = new Map<string, AfProfile[]>();
  const keysOf = new Map<number, Set<string>>();
  for (const sq of squads)
    for (const p of sq.players) {
      if (!keysOf.has(p.id)) {
        keysOf.set(p.id, new Set());
        const b = p.birth?.slice(0, 10);
        if (b) {
          byBirth.set(b, [...(byBirth.get(b) ?? []), p]);
          byYear.set(b.slice(0, 4), [...(byYear.get(b.slice(0, 4)) ?? []), p]);
        }
      }
      keysOf.get(p.id)!.add(`${sq.teamId}|${sq.season}`);
    }
  // A match on the exact birth day beats one with day and month swapped, which beats birth year only.
  const find = (o: OurPlayer): { pick: AfProfile; tier: number } | null => {
    const day = o.birth.slice(0, 10);
    for (const [tier, d] of [
      [200, day],
      [100, swapDayMonth(day)],
    ] as const) {
      if (!d) continue;
      const c = (byBirth.get(d) ?? []).filter((x) => namesMeet(x, o.name));
      const pick = c.length ? pickProfile(c, { ...o, birth: d }) : null;
      if (pick) return { pick, tier };
      if (c.length) return null;
    }
    const y = (byYear.get(day.slice(0, 4)) ?? []).filter((x) => namesCover(x, o.name));
    return y.length === 1 ? { pick: y[0]!, tier: 0 } : null;
  };
  // How well our name fits a profile: matched words, plus a bonus when every word matches.
  const fit = (af: AfProfile, ours: string) => {
    const t = theirWords(af);
    const w = words(ours);
    const hit = w.filter((x) => t.has(x)).length;
    return hit + (hit === w.length ? 10 : 0);
  };
  // One API player can be only one of ours: the best name fit wins; a tie gives him to nobody.
  const claims = new Map<number, { id: string; score: number }[]>();
  for (const o of ours) {
    const found = find(o);
    if (!found) continue;
    const { pick, tier } = found;
    claims.set(pick.id, [
      ...(claims.get(pick.id) ?? []),
      { id: o.id, score: tier + fit(pick, o.name) },
    ]);
  }
  const apiId = new Map<string, number>();
  const seasons = new Map<string, Set<string>>();
  for (const [afId, list] of claims) {
    const ranked = [...list].sort((a, b) => b.score - a.score);
    const [top, next] = ranked;
    if (!top || (next && next.score === top.score)) continue;
    apiId.set(top.id, afId);
    seasons.set(top.id, keysOf.get(afId)!);
  }
  return { apiId, seasons };
}

/** Every pair of our players sharing a team season, with the first one they shared. */
export function seasonLinks(seasons: Map<string, Set<string>>): Map<string, string> {
  const at = new Map<string, string[]>();
  for (const [id, keys] of seasons) for (const k of keys) at.set(k, [...(at.get(k) ?? []), id]);
  const links = new Map<string, string>();
  const order = [...at.keys()].sort((a, b) => Number(a.split("|")[1]) - Number(b.split("|")[1]));
  for (const k of order) {
    const ids = [...at.get(k)!].sort();
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}|${ids[j]}`;
        if (!links.has(key)) links.set(key, k);
      }
  }
  return links;
}
