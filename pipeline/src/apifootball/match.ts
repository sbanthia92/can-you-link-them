/**
 * Pure logic for settling unsure pairs with API-Football match line-ups.
 * Rule: two players are linked if both were in the same club's match-day squad
 * (starting XI or bench) for one competitive game. National teams never count.
 */

/** A player profile as API-Football returns it (only the fields we use). */
export interface AfProfile {
  id: number;
  name: string;
  firstname: string | null;
  lastname: string | null;
  birth: string | null;
}

/** One team a player played for, with the seasons (start years) listed. */
export interface AfPlayerTeam {
  teamId: number;
  seasons: number[];
}

/** One competitive fixture of a team, with that team's match-day squad. */
export interface AfSquad {
  fixtureId: number;
  teamId: number;
  season: number;
  /** Player ids in the starting XI and on the bench; null if no line-up. */
  squad: number[] | null;
  /** True if the line-up has no bench list, so it can prove a link but not rule one out. */
  benchMissing?: boolean;
}

export type MatchdayVerdict =
  { kind: "linked"; fixtureId: number } | { kind: "not linked" } | { kind: "unsure"; why: string };

/** Lower case, no accents, letters and spaces only. */
export function normName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ø/gi, "o")
    .replace(/ß/g, "ss")
    .replace(/ł/gi, "l")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Search words to try for a player name: last word, then first word.
 * API-Football only accepts letters, digits and spaces ,
 * with at least 4 characters, so accents and punctuation are dropped.
 */
export function searchTerms(name: string): string[] {
  const clean = name.replace(/\s*\(.*?\)\s*/g, " ").trim();
  const words = clean
    .split(/\s+/)
    .map(normName)
    .filter((w) => w.length >= 4);
  const out = new Set<string>();
  const last = words.at(-1);
  if (last) out.add(last);
  if (words.length > 1 && words[0]) out.add(words[0]);
  return [...out];
}

/**
 * Pick the API-Football profile for our player. The birth date must match
 * exactly; if several do, a name word must also match. Returns null if not
 * exactly one profile fits.
 */
export function pickProfile(
  candidates: AfProfile[],
  player: { name: string; birth: string },
): AfProfile | null {
  const birth = player.birth.slice(0, 10);
  const sameBirth = uniqueById(candidates.filter((c) => c.birth?.slice(0, 10) === birth));
  if (sameBirth.length <= 1) return sameBirth[0] ?? null;
  const ours = new Set(normName(player.name).split(" "));
  const named = sameBirth.filter((c) =>
    normName([c.name, c.firstname, c.lastname].filter(Boolean).join(" "))
      .split(" ")
      .some((w) => w.length >= 3 && ours.has(w)),
  );
  return named.length === 1 ? (named[0] ?? null) : null;
}

function uniqueById<T extends { id: number }>(xs: T[]): T[] {
  const seen = new Map<number, T>();
  for (const x of xs) if (!seen.has(x.id)) seen.set(x.id, x);
  return [...seen.values()];
}

/**
 * Team seasons where both players are listed, limited to seasons that touch
 * the calendar years [from, to]. A season starting in year S runs into S+1,
 * so seasons from-1 .. to can matter. National teams are dropped.
 */
export function sharedTeamSeasons(
  a: AfPlayerTeam[],
  b: AfPlayerTeam[],
  from: number,
  to: number,
  isNational: (teamId: number) => boolean,
): { teamId: number; season: number }[] {
  const out: { teamId: number; season: number }[] = [];
  for (const ta of a) {
    if (isNational(ta.teamId)) continue;
    const tb = b.find((t) => t.teamId === ta.teamId);
    if (!tb) continue;
    for (const s of ta.seasons)
      if (s >= from - 1 && s <= to && tb.seasons.includes(s))
        out.push({ teamId: ta.teamId, season: s });
  }
  return out.sort((x, y) => x.teamId - y.teamId || x.season - y.season);
}

/**
 * Settle one pair from the squads of the team seasons they share.
 * Linked: some fixture lists both. Not linked: every fixture of every shared
 * team season has a line-up and none lists both, and the players are known
 * in API-Football. Anything else stays unsure.
 */
export function settlePair(
  aId: number,
  bId: number,
  shared: { teamId: number; season: number }[],
  squads: AfSquad[],
): MatchdayVerdict {
  let missing = 0;
  let total = 0;
  for (const ts of shared) {
    const games = squads.filter((s) => s.teamId === ts.teamId && s.season === ts.season);
    if (games.length === 0) return { kind: "unsure", why: "no fixtures for a shared team season" };
    for (const g of games) {
      total++;
      if (g.squad?.includes(aId) && g.squad.includes(bId))
        return { kind: "linked", fixtureId: g.fixtureId };
      if (!g.squad || g.benchMissing) missing++;
    }
  }
  if (shared.length === 0) return { kind: "unsure", why: "no shared team season in API-Football" };
  if (missing > 0)
    return { kind: "unsure", why: `${missing} of ${total} fixtures have no line-up` };
  return { kind: "not linked" };
}

/** League names we treat as not competitive. */
export function isCompetitive(leagueName: string): boolean {
  return !/friendl/i.test(leagueName);
}

/** A club stint as stored in links.json.gz. */
export interface PackClub {
  club: string;
  from: number;
  to: number | null;
}

/**
 * The calendar years two players' stints at the same club overlap, widest
 * span over all their shared clubs. Null if they never overlap.
 */
export function pairWindow(
  a: PackClub[],
  b: PackClub[],
  nowYear: number,
): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null;
  for (const ca of a)
    for (const cb of b) {
      if (ca.club !== cb.club) continue;
      const from = Math.max(ca.from, cb.from);
      const to = Math.min(ca.to ?? nowYear, cb.to ?? nowYear);
      if (from > to) continue;
      best = best ? { from: Math.min(best.from, from), to: Math.max(best.to, to) } : { from, to };
    }
  return best;
}

/** Finished fixtures only: a line-up for a game not yet played proves nothing. */
export function isFinished(statusShort: string): boolean {
  return ["FT", "AET", "PEN", "AWD", "WO"].includes(statusShort);
}
