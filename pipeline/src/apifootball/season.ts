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
  league?: { id?: number | null; name?: string | null; season?: number | null } | null;
  games?: { appearences?: number | null; position?: string | null } | null;
}

/** Club friendlies (league 667, or "friendl" in the name): never counted. */
const FRIENDLY_IDS = new Set([667]);
export const friendly = (st: SeasonStat): boolean =>
  FRIENDLY_IDS.has(st.league?.id ?? -1) || /friendl/i.test(st.league?.name ?? "");

/**
 * Official one-off and summer competitions the API files under the wrong
 * season: the Club World Cup (Modrić's June 2025 games came under Real Madrid
 * 2025-26) and the super cups (Kerkez's August 2025 Community Shield came under
 * Liverpool 2024-25). League ids: 15 Club World Cup, 528 Community Shield,
 * 529 DFL-Supercup, 526 Trophée des Champions, 547 Supercoppa, 556 Supercopa,
 * 531 UEFA Super Cup. These count, but under the season of the club's first
 * game in that edition (see editionSeasons); without that date they don't count.
 */
export const MOVED_IDS = [15, 528, 529, 526, 547, 556, 531] as const;
const MOVED_NAMES =
  /club world cup|community shield|super ?cup|supercopa|supercoppa|troph[ée]e des champions/i;
export const moved = (st: SeasonStat): boolean =>
  !friendly(st) &&
  ((MOVED_IDS as readonly number[]).includes(st.league?.id ?? -1) ||
    MOVED_NAMES.test(st.league?.name ?? ""));

/** Club season (start year) of a match date: July on is the new season. "2025-08-10" → 2025. */
export function clubSeasonOf(date: string): number {
  const y = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 7 ? y : y - 1;
}

/** One match from API-Football /fixtures. */
export interface FixtureRow {
  fixture: { date: string };
  league: { id: number; season: number };
  teams: { home: { id: number }; away: { id: number } };
}

/** Key of one club's games in one competition edition: "league|API season|team". */
export const editionKey = (league: number, apiSeason: number, team: number) =>
  `${league}|${apiSeason}|${team}`;

/**
 * For each club in each edition, the club season of its first game there.
 * A tournament counts whole in the season it started in: the June-July 2025
 * Club World Cup is 2024-25; the August 2025 Community Shield is 2025-26.
 */
export function editionSeasons(fixtures: FixtureRow[]): Map<string, number> {
  const first = new Map<string, string>();
  for (const f of fixtures) {
    const d = f.fixture?.date?.slice(0, 10);
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    for (const t of [f.teams.home.id, f.teams.away.id]) {
      const k = editionKey(f.league.id, f.league.season, t);
      const was = first.get(k);
      if (!was || d < was) first.set(k, d);
    }
  }
  return new Map([...first].map(([k, d]) => [k, clubSeasonOf(d)]));
}

/**
 * This team's appearances by club season, from one player's season lines.
 * Friendlies never count. Club World Cup and super cup lines go to the season
 * from `editions`, and are left out when it has no date for them. Every other
 * line counts in its own season (the queried one when it has none).
 */
export function appearancesBySeason(
  stats: SeasonStat[] | undefined,
  teamId: number,
  season: number,
  editions: Map<string, number> = new Map(),
): Map<number, number> {
  const out = new Map<number, number>();
  for (const st of stats ?? []) {
    if (st.team?.id !== teamId || friendly(st)) continue;
    const n = st.games?.appearences ?? 0;
    if (!n) continue;
    let s: number | undefined = st.league?.season ?? season;
    if (moved(st)) {
      const id = st.league?.id;
      s =
        id == null ? undefined : editions.get(editionKey(id, st.league?.season ?? season, teamId));
    } else if (s !== season) continue;
    if (s === undefined) continue;
    out.set(s, (out.get(s) ?? 0) + n);
  }
  return out;
}

/**
 * Appearances for this team in this season, in the league, cups and European
 * games. League games alone aren't enough: the API is missing many league
 * lines for older seasons (Rooney's Man Utd 2010-11 has only FA Cup and
 * Champions League lines). Club World Cup and super cups count in their real
 * season (see appearancesBySeason); friendlies don't.
 */
export function appearances(
  stats: SeasonStat[] | undefined,
  teamId: number,
  season: number,
  editions: Map<string, number> = new Map(),
): number {
  return appearancesBySeason(stats, teamId, season, editions).get(season) ?? 0;
}

export interface OurPlayer {
  id: string;
  name: string;
  birth: string;
  /** Wikipedia language count; breaks a tie between two of ours with the same name and birth. */
  sitelinks?: number;
}

/** Name words of 3+ letters; a short-only name like "Jô" keeps its short words. */
const words = (s: string) => {
  const all = normName(s).split(" ").filter(Boolean);
  const long = all.filter((w) => w.length >= 3);
  return long.length ? long : all;
};
/** Their name words, plus each pair of neighbours joined ("El Mohamady" also gives "elmohamady"). */
const theirWords = (af: AfProfile) =>
  new Set(
    [af.name, af.firstname ?? "", af.lastname ?? ""].flatMap((n) => {
      const w = normName(n).split(" ").filter(Boolean);
      return [...w, ...w.slice(1).map((x, i) => w[i] + x)];
    }),
  );

/** Edit distance between two short words. */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Same word allowing a transliteration slip: 1 letter off for 4+ letters, 2 for 6+
 * ("Kuzyayev"/"Kuzyaev", "Hegazi"/"Hegazy", "Bojinov"/"Bozhinov").
 */
export function closeWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  return editDistance(a, b) <= (Math.max(a.length, b.length) >= 6 ? 2 : 1);
}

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

/**
 * Hand-checked cases where API-Football's birth date differs from Wikidata's: our id → API date.
 * Rafinha (Barcelona, Inter): born 12 Feb 1993 (Wikipedia, FC Barcelona); API-Football says 1992.
 */
export const API_BIRTH: Record<string, string> = { Q455611: "1992-02-12" };

/**
 * Hand-checked API player ids, for nicknames no rule can match: our id → API id.
 * Cucho Hernández (Watford, Mallorca, Getafe) is Juan Camilo Hernández, API player 47582.
 */
export const API_ID: Record<string, number> = { Q27037962: 47582 };

/** Dates 1 to 3 days either side of "1988-02-29" (not the day itself). */
export function nearDays(d: string): string[] {
  const t = Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(t)) return [];
  return [-3, -2, -1, 1, 2, 3].map((k) => new Date(t + k * 86400000).toISOString().slice(0, 10));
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
): { apiId: Map<string, number>; seasons: Map<string, Set<string>>; why: Map<string, string> } {
  const byBirth = new Map<string, AfProfile[]>();
  const noBirth: AfProfile[] = [];
  const byYear = new Map<string, AfProfile[]>();
  const keysOf = new Map<number, Set<string>>();
  const byWord = new Map<string, AfProfile[]>();
  for (const sq of squads)
    for (const p of sq.players) {
      if (!keysOf.has(p.id)) {
        keysOf.set(p.id, new Set());
        for (const w of theirWords(p)) byWord.set(w, [...(byWord.get(w) ?? []), p]);
        const b = p.birth?.slice(0, 10);
        if (b) {
          byBirth.set(b, [...(byBirth.get(b) ?? []), p]);
          byYear.set(b.slice(0, 4), [...(byYear.get(b.slice(0, 4)) ?? []), p]);
        } else noBirth.push(p);
      }
      keysOf.get(p.id)!.add(`${sq.teamId}|${sq.season}`);
    }
  const why = new Map<string, string>(); // our id → why no API player was matched
  const show = (c: AfProfile[]) =>
    c
      .slice(0, 3)
      .map((x) => x.name)
      .join(", ");
  // Exact birth day beats day and month swapped, then birth year only, then (API has no
  // birth date) the full name of 2+ words.
  const byId = new Map<number, AfProfile>();
  for (const sq of squads) for (const p of sq.players) byId.set(p.id, p);
  const find = (o: OurPlayer): { pick: AfProfile; tier: number } | null => {
    const hand = API_ID[o.id];
    if (hand !== undefined && byId.has(hand)) return { pick: byId.get(hand)!, tier: 1000 };
    const day = o.birth.slice(0, 10);
    // same first initial when we have a first name ("Daler" / "D. Kuzyaev")
    const ourWords = words(o.name);
    const initial = (x: AfProfile) =>
      ourWords.length < 2 ||
      [x.firstname ?? "", x.name].some((f) => normName(f).startsWith(ourWords[0]![0]!));
    for (const [tier, d] of [
      [200, day],
      [200, API_BIRTH[o.id] ?? null],
      [100, swapDayMonth(day)],
    ] as const) {
      if (!d) continue;
      const c = (byBirth.get(d) ?? []).filter((x) => namesMeet(x, o.name));
      const pick = c.length ? pickProfile(c, { ...o, birth: d }) : null;
      if (pick) return { pick, tier };
      // twins or brothers born the same day: the first initial decides (W. Keane, M. Keane)
      const byInitial = c.filter(initial);
      if (c.length > 1 && byInitial.length === 1) return { pick: byInitial[0]!, tier };
      if (c.length) {
        why.set(o.id, `several API players born ${d} fit the name: ${show(c)}`);
        return null;
      }
    }
    // Same birth day, last name spelled a little differently (transliteration).
    const last = words(o.name).at(-1) ?? "";
    // ...and the same first initial (see initial above).
    const spelt = (byBirth.get(day) ?? []).filter(
      (x) => initial(x) && [...theirWords(x)].some((w) => closeWord(w, last)),
    );
    if (spelt.length === 1) return { pick: spelt[0]!, tier: 50 };
    // A birth date a few days off (typos, 29 February) with a matching name.
    const near = nearDays(day)
      .flatMap((d) => byBirth.get(d) ?? [])
      .filter((x) => namesMeet(x, o.name));
    if (near.length === 1) return { pick: near[0]!, tier: 150 };
    const y = (byYear.get(day.slice(0, 4)) ?? []).filter((x) => namesCover(x, o.name));
    if (y.length === 1) return { pick: y[0]!, tier: 0 };
    if (y.length > 1) {
      why.set(o.id, `several API players born ${day.slice(0, 4)} have this name: ${show(y)}`);
      return null;
    }
    const n = words(o.name).length >= 2 ? noBirth.filter((x) => namesCover(x, o.name)) : [];
    if (n.length === 1) return { pick: n[0]!, tier: -100 };
    // Birth year one off (a wrong year in one source) with the full name of 2+ words.
    const yr = Number(day.slice(0, 4));
    const off =
      words(o.name).length >= 2
        ? [yr - 1, yr + 1]
            .flatMap((v) => byYear.get(String(v)) ?? [])
            .filter((x) => namesCover(x, o.name))
        : [];
    if (off.length === 1) return { pick: off[0]!, tier: -150 };
    const sameDay = byBirth.get(day) ?? [];
    const surname = (byWord.get(last) ?? [])
      .slice(0, 3)
      .map((x) => `${x.name} ${x.birth?.slice(0, 10) ?? "no birth date"}`)
      .join(", ");
    why.set(
      o.id,
      n.length > 1
        ? `several API players without a birth date have this name: ${show(n)}`
        : sameDay.length
          ? `API players born that day have other names: ${show(sameDay)}`
          : "no API player born that day or with this full name",
    );
    if (surname) why.set(o.id, `${why.get(o.id)}; same last name in API: ${surname}`);
    return null;
  };
  // How well our name fits a profile: matched words, plus a bonus when every word matches.
  const fit = (af: AfProfile, ours: string) => {
    const t = theirWords(af);
    const w = words(ours);
    // "Rob" counts for "Robert"; our last name as their last name beats a middle name.
    const same = (x: string, y: string) =>
      closeWord(x, y) || (x.length >= 3 && y.startsWith(x)) || (y.length >= 3 && x.startsWith(y));
    const hit = w.filter((x) => t.has(x) || [...t].some((y) => same(x, y))).length;
    const lastName =
      normName(af.lastname || af.name)
        .split(" ")
        .at(-1) ?? "";
    const lastBonus = w.length > 1 && w.at(-1) === lastName ? 5 : 0;
    return hit + (hit === w.length ? 10 : 0) + lastBonus;
  };
  // One API player can be only one of ours: the best name fit wins; a tie gives him to nobody.
  const claims = new Map<number, { id: string; score: number; o: OurPlayer }[]>();
  for (const o of ours) {
    const found = find(o);
    if (!found) continue;
    const { pick, tier } = found;
    claims.set(pick.id, [
      ...(claims.get(pick.id) ?? []),
      { id: o.id, score: tier + fit(pick, o.name), o },
    ]);
  }
  const apiId = new Map<string, number>();
  const seasons = new Map<string, Set<string>>();
  for (const [afId, list] of claims) {
    const ranked = [...list].sort((a, b) => b.score - a.score);
    // Same name and birth day (likely one person listed twice in Wikidata): the better known wins.
    const same = (a: OurPlayer, b: OurPlayer) =>
      normName(a.name) === normName(b.name) && a.birth.slice(0, 10) === b.birth.slice(0, 10);
    const best = ranked.filter((c) => c.score === ranked[0]!.score);
    if (best.length > 1 && best.every((c) => same(c.o, best[0]!.o))) {
      best.sort((a, b) => (b.o.sitelinks ?? 0) - (a.o.sitelinks ?? 0));
      if ((best[0]!.o.sitelinks ?? 0) > (best[1]!.o.sitelinks ?? 0))
        ranked.splice(
          0,
          best.length,
          ...best.map((c, i) => (i ? { ...c, score: c.score - 1 } : c)),
        );
    }
    const [top, next] = ranked;
    if (!top || (next && next.score === top.score)) {
      for (const c of list) {
        const rivals = list
          .filter((r) => r.id !== c.id && r.score === top?.score)
          .map((r) => `${r.o.name} (${r.id})`)
          .join(", ");
        why.set(c.id, `tie with ${rivals || "another of ours"} for API player ${afId}`);
      }
      continue;
    }
    for (const c of ranked.slice(1))
      why.set(c.id, `API player ${afId} went to a better match (${top.id})`);
    apiId.set(top.id, afId);
    seasons.set(top.id, keysOf.get(afId)!);
  }
  return { apiId, seasons, why };
}

/**
 * A player our Wikidata list lacks, or has with a wrong name or birth date. `insteadOf` is
 * the player (our id) his API-Football record was matched to, when there was one.
 */
export type RightPlayer = OurPlayer & { insteadOf?: string };

/**
 * Hand club seasons matched to the wrong person to the right one (raw/right-players.json):
 * Ronald Araújo's Barcelona seasons were filed under Lucas Santos da Silva, who has the same
 * birthday and shares the words "da Silva". Does nothing once the right player is matched.
 * Changes `seasons` and `apiId`; returns how many players it moved.
 */
export function giveToRightPlayer(
  seasons: Map<string, Set<string>>,
  apiId: Map<string, number>,
  fixes: RightPlayer[],
): number {
  let n = 0;
  for (const { insteadOf, id } of fixes) {
    const keys = insteadOf && seasons.get(insteadOf);
    if (!insteadOf || !keys || seasons.has(id)) continue;
    seasons.set(id, keys);
    seasons.delete(insteadOf);
    const api = apiId.get(insteadOf);
    if (api !== undefined) apiId.set(id, api);
    apiId.delete(insteadOf);
    n++;
  }
  return n;
}

/** A club season the API lists for a player who wasn't at that club then: [our id, name, club, season]. */
export type WrongClub = [id: string, name: string, club: string, season: number];

/**
 * Take out the club seasons known to be wrong (raw/wrong-clubs.json). API-Football
 * files some games under the wrong club: one the player joined later (Elliot
 * Anderson at Nottingham Forest in 2022-23; he joined in 2024) or one he had
 * just left (Neymar at Barcelona in 2017-18). The list also holds seasons that
 * belong to another player with a similar name. A player left with no club season
 * drops out. Changes `seasons`; returns how many club seasons it took out.
 */
export function dropWrongClubs(
  seasons: Map<string, Set<string>>,
  wrong: WrongClub[],
  teamName: Map<number, string>,
): number {
  const bad = new Set(wrong.map(([id, , club, season]) => `${id}|${club}|${season}`));
  let n = 0;
  for (const [id, keys] of seasons) {
    const good = [...keys].filter((k) => {
      const [team, season] = k.split("|");
      return !bad.has(`${id}|${teamName.get(Number(team))}|${season}`);
    });
    if (good.length === keys.size) continue;
    n += keys.size - good.length;
    if (good.length) seasons.set(id, new Set(good));
    else seasons.delete(id);
  }
  return n;
}

/**
 * Club seasons the API leaves a player out of (raw/missing-players.json). Players it
 * has in none of our club seasons also carry the nationality and position to show.
 */
export interface MissingPlayer {
  id: string;
  name: string;
  nationality?: string;
  position?: string;
  seasons: [club: string, season: number][];
}

/**
 * Add the club seasons API-Football leaves out (raw/missing-players.json), such as
 * Christopher Samba at Blackburn in 2010-11. Each one was checked on Wikipedia: the
 * player has at least one appearance for that club that season. Changes `seasons`;
 * returns how many club seasons it added and the lines whose club or player we don't know.
 */
export function addMissingPlayers(
  seasons: Map<string, Set<string>>,
  missing: MissingPlayer[],
  teamSeasons: { teamId: number; season: number }[],
  teamName: Map<number, string>,
  known: Set<string>,
): { added: number; unknown: string[] } {
  const team = new Map(
    teamSeasons.map((ts) => [
      `${teamName.get(ts.teamId)}|${ts.season}`,
      `${ts.teamId}|${ts.season}`,
    ]),
  );
  let added = 0;
  const unknown: string[] = [];
  for (const { id, name, seasons: list } of missing)
    for (const [club, season] of list) {
      const key = team.get(`${club}|${season}`);
      if (!key || !known.has(id)) {
        unknown.push(`${name} (${id}): ${club} ${season}`);
        continue;
      }
      const keys = seasons.get(id) ?? new Set<string>();
      if (keys.has(key)) continue;
      seasons.set(id, keys.add(key));
      added++;
    }
  return { added, unknown };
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
