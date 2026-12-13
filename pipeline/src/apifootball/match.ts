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
/** Greek and Cyrillic letters that look Latin (data sometimes has "Αrda" with a Greek Alpha). */
const LOOKALIKE: Record<string, string> = {
  Α: "A",
  Β: "B",
  Ε: "E",
  Ζ: "Z",
  Η: "H",
  Ι: "I",
  Κ: "K",
  Μ: "M",
  Ν: "N",
  Ο: "O",
  Ρ: "P",
  Τ: "T",
  Υ: "Y",
  Χ: "X",
  ο: "o",
  ν: "v",
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
};

export function normName(s: string): string {
  return s
    .replace(/[\u0370-\u03ff\u0400-\u04ff]/g, (ch) => LOOKALIKE[ch] ?? ch)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ø/gi, "o")
    .replace(/æ/gi, "ae")
    .replace(/ß/g, "ss")
    .replace(/ł/gi, "l")
    .replace(/[đð]/gi, "d")
    .replace(/þ/gi, "th")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Search terms to try for a player name. API-Football matches part of a name,
 * accepts only letters, digits and spaces, and needs 4+ characters. It does
 * not ignore accents, so for "Ødegaard" we also try the plain run "degaard".
 * Short surnames use the last words together ("van der sar", "emre can").
 */
export function searchTerms(name: string): string[] {
  const clean = name.replace(/\s*\(.*?\)\s*/g, " ").trim();
  const raw = clean.split(/\s+/).filter(Boolean);
  const plain = raw.map(normName);
  const out = new Set<string>();
  const last = plain.at(-1) ?? "";
  if (last.length >= 4) out.add(last);
  else if (plain.length > 1) {
    const tail = plain.slice(-2).join(" ");
    out.add(tail.length >= 4 ? tail : plain.join(" "));
    if (plain.length > 2) out.add(plain.slice(-3).join(" "));
  }
  const lastRaw = raw.at(-1) ?? "";
  if (/[^A-Za-z'-]/.test(lastRaw)) {
    const runs = lastRaw.split(/[^A-Za-z]+/).filter((r) => r.length >= 4);
    const longest = runs.sort((x, y) => y.length - x.length)[0];
    if (longest) out.add(longest.toLowerCase());
  }
  if (plain.length > 1 && (plain[0] ?? "").length >= 4) out.add(plain[0]!);
  return [...out].filter((t) => t.length >= 4);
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
  if (sameBirth.length === 0) return sameYearFullName(candidates, player);
  if (sameBirth.length === 1) return sameBirth[0] ?? null;
  // tie: the one whose names share the most words with ours (first name counts double)
  const ours = normName(player.name)
    .split(" ")
    .filter((w) => w.length >= 2);
  const first = ours[0];
  const score = (c: AfProfile) => {
    const theirs = new Set(
      normName([c.name, c.firstname, c.lastname].filter(Boolean).join(" ")).split(" "),
    );
    let n = 0;
    for (const w of ours) if (theirs.has(w)) n += w === first ? 2 : 1;
    return n;
  };
  const ranked = sameBirth.map((c) => ({ c, n: score(c) })).sort((x, y) => y.n - x.n);
  const [top, next] = ranked;
  return top && top.n > 0 && top.n > (next?.n ?? 0) ? top.c : null;
}

/**
 * Fallback when no birth date matches (our date can be off, or only a year):
 * same birth year and the full name matches exactly, and only one person fits.
 */
function sameYearFullName(
  candidates: AfProfile[],
  player: { name: string; birth: string },
): AfProfile | null {
  const year = player.birth.slice(0, 4);
  const ours = normName(player.name.replace(/\s*\(.*?\)\s*/g, " "));
  const fits = uniqueById(
    candidates.filter((c) => {
      if (!c.birth?.startsWith(year)) return false;
      const full = normName(`${c.firstname ?? ""} ${c.lastname ?? ""}`);
      return full === ours || normName(c.name) === ours;
    }),
  );
  return fits.length === 1 ? (fits[0] ?? null) : null;
}

function uniqueById<T extends { id: number }>(xs: T[]): T[] {
  const seen = new Map<number, T>();
  for (const x of xs) if (!seen.has(x.id)) seen.set(x.id, x);
  return [...seen.values()];
}

/**
 * Team seasons to check for a pair: every season from-1 .. to (a season
 * starting in year S runs into S+1) of each club team both players are
 * listed for at any time. API-Football's per-player season lists have gaps,
 * so we don't trust them to say when a player was there; the line-ups decide.
 * National teams are dropped.
 */
export function sharedTeamSeasons(
  a: AfPlayerTeam[],
  b: AfPlayerTeam[],
  from: number,
  to: number,
  isNational: (teamId: number) => boolean,
): { teamId: number; season: number }[] {
  const out: { teamId: number; season: number }[] = [];
  const teams = new Set(a.map((t) => t.teamId));
  for (const t of [...new Set(b.map((x) => x.teamId))].sort((x, y) => x - y)) {
    if (!teams.has(t) || isNational(t)) continue;
    for (let s = from - 1; s <= to; s++) out.push({ teamId: t, season: s });
  }
  return out;
}

/**
 * Settle one pair from the squads of the team seasons they share.
 * Linked: some fixture lists both. Not linked: every fixture of every shared
 * team season has a full line-up, none lists both, and each player shows up
 * in at least one of them (proof the data covers them). Otherwise unsure.
 */
export function settlePair(
  aId: number,
  bId: number,
  shared: { teamId: number; season: number }[],
  squads: AfSquad[],
): MatchdayVerdict {
  if (shared.length === 0) return { kind: "unsure", why: "no shared team season in API-Football" };
  let missing = 0;
  let emptySeasons = 0;
  let seenA = false;
  let seenB = false;
  for (const ts of shared) {
    const games = squads.filter((s) => s.teamId === ts.teamId && s.season === ts.season);
    if (games.length === 0) emptySeasons++;
    for (const g of games) {
      const hasA = g.squad?.includes(aId) ?? false;
      const hasB = g.squad?.includes(bId) ?? false;
      if (hasA && hasB) return { kind: "linked", fixtureId: g.fixtureId };
      seenA ||= hasA;
      seenB ||= hasB;
      if (!g.squad || g.benchMissing) missing++;
    }
  }
  if (emptySeasons > 0) return { kind: "unsure", why: "no fixtures for a shared team season" };
  if (missing > 0) return { kind: "unsure", why: "some fixtures have no full line-up" };
  if (!seenA || !seenB) return { kind: "unsure", why: "a player never appears in these line-ups" };
  return { kind: "not linked" };
}

/** League names we treat as not competitive. */
export function isCompetitive(leagueName: string): boolean {
  return !/friendl/i.test(leagueName);
}

/** A club stint as stored in links.json.gz. */
export interface PackClub {
  club: string;
  name?: string;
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

/**
 * Map our clubs to API-Football team ids from players we already found:
 * each found player votes for the API team whose seasons overlap their stint
 * at our club. A club gets a team only with 2+ votes and a clear majority.
 */
export function clubTeamVotes(
  found: { clubs: PackClub[]; teams: AfPlayerTeam[] }[],
  nowYear: number,
): Map<string, number> {
  const votes = new Map<string, Map<number, number>>();
  for (const f of found)
    for (const c of f.clubs) {
      const to = c.to ?? nowYear;
      const hits = f.teams.filter((t) => t.seasons.some((s) => s >= c.from - 1 && s <= to));
      if (hits.length === 0) continue;
      const v = votes.get(c.club) ?? new Map<number, number>();
      for (const t of hits) v.set(t.teamId, (v.get(t.teamId) ?? 0) + 1 / hits.length);
      votes.set(c.club, v);
    }
  const out = new Map<string, number>();
  for (const [club, v] of votes) {
    const ranked = [...v.entries()].sort((x, y) => y[1] - x[1]);
    const [best, second] = ranked;
    if (best && best[1] >= 2 && best[1] >= 2 * (second?.[1] ?? 0)) out.set(club, best[0]);
  }
  return out;
}

/**
 * Team seasons whose squad list may hold this player: the last two seasons of
 * each stint at a mapped club, newest stint first, 2008 on (API-Football's
 * squad lists are thin before that).
 */
export function rosterSeasons(
  clubs: PackClub[],
  clubTeam: Map<string, number>,
  nowYear: number,
): { teamId: number; season: number }[] {
  const out: { teamId: number; season: number }[] = [];
  for (const c of [...clubs].sort((x, y) => (y.to ?? nowYear) - (x.to ?? nowYear))) {
    const teamId = clubTeam.get(c.club);
    if (teamId === undefined) continue;
    const to = Math.min(c.to ?? nowYear, nowYear);
    for (const s of [to - 1, to])
      if (s >= 2008 && s >= c.from - 1 && !out.some((o) => o.teamId === teamId && o.season === s))
        out.push({ teamId, season: s });
  }
  return out.slice(0, 4);
}

/** Pick the API team for a club by name: exactly one club (not a national team) with the same plain name. */
export function pickTeamByName(
  candidates: { id: number; name: string; national: boolean }[],
  clubName: string,
): number | null {
  const ours = normName(clubName);
  const fits = candidates.filter((c) => !c.national && normName(c.name) === ours);
  return fits.length === 1 ? (fits[0]?.id ?? null) : null;
}

/**
 * Stretches of time a player was surely at a team, from the days he was in its
 * match-day squad: days within `maxGap` of each other join into one stretch (a
 * longer gap may hide a loan away). ISO dates in, inclusive [first, last] out.
 */
export function appearanceSpans(days: string[], maxGap = 45): [string, string][] {
  const sorted = [...new Set(days)].sort();
  const out: [string, string][] = [];
  const dayNo = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
  for (const d of sorted) {
    const last = out.at(-1);
    if (last && dayNo(d) - dayNo(last[1]) <= maxGap) last[1] = d;
    else out.push([d, d]);
  }
  return out;
}

/** One transfer from API-Football's /transfers. */
export interface AfTransfer {
  date: string;
  type: string | null;
  inTeam: number;
  outTeam: number;
}

/** A dated move at one team, in the shape the club season-page check uses. */
export interface TeamMove {
  dir: "in" | "out";
  loan: boolean;
  date: string;
  until?: string;
}

const isLoan = (t: string | null) => /^\s*loan\b/i.test(t ?? "");
const isReturn = (t: string | null) => /back|return|end of loan/i.test(t ?? "");

/**
 * Moves at one team from a player's transfer list. A loan away ends on the date
 * of his next move back to the team; a loan here ends on his next move out of it.
 * Loan returns count as arrivals or departures but not as loans. Bad dates are
 * dropped.
 */
export function teamMoves(transfers: AfTransfer[], teamId: number): TeamMove[] {
  const list = transfers
    .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const out: TeamMove[] = [];
  list.forEach((t, i) => {
    const later = list.slice(i + 1);
    if (t.outTeam === teamId) {
      const loan = isLoan(t.type) && !isReturn(t.type);
      const move: TeamMove = { dir: "out", loan, date: t.date };
      if (loan) {
        const back = later.find((x) => x.inTeam === teamId);
        if (back) move.until = back.date;
      }
      out.push(move);
    }
    if (t.inTeam === teamId) {
      const loan = isLoan(t.type) && !isReturn(t.type);
      const move: TeamMove = { dir: "in", loan, date: t.date };
      if (loan) {
        const gone = later.find((x) => x.outTeam === teamId);
        if (gone) move.until = gone.date;
      }
      out.push(move);
    }
  });
  return out;
}
