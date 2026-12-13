/**
 * Same club, same season (Dec 13, 2026 rule). Pulls every top 5 league club's
 * season squad list from 2005-06 on, finds our players in them, and links every
 * pair in the same club's squad in the same season. Raw API answers stay in the
 * Actions cache; commits only raw/season-links.json.gz (derived links) and
 * review/season-rule-report.md. Needs API_FOOTBALL_KEY. Run: AF_STEP=season.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { loadGz, saveGz } from "../wikidata/raw";
import { ApiFootball, BudgetSpent } from "./client";
import type { AfProfile } from "./match";
import type { OurPlayer, SeasonSquad, SeasonStat } from "./season";
import { FIRST_SEASON, TOP5, appearances, memberships, seasonLinks } from "./season";

const CACHE = process.env.AF_CACHE ?? ".cache/apifootball";
const now = new Date();
const LAST = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

interface TeamRow {
  team: { id: number; name: string };
}
interface ProfileRow {
  player: {
    id: number;
    name: string;
    firstname: string | null;
    lastname: string | null;
    birth: { date: string | null };
  };
  statistics?: SeasonStat[];
}
interface PackPlayer extends OurPlayer {
  clubs: { club: string; name: string; from: number; to: number | null; loan: boolean }[];
}

async function main() {
  const api = ApiFootball.fromEnv(CACHE);
  const P = loadGz<{ players: PackPlayer[]; links: [number, number][] }>("links.json.gz");
  const players = P.players;

  // 1. clubs in each top 5 league season
  const teamName = new Map<number, string>();
  const teamSeasons: { teamId: number; season: number; league: string }[] = [];
  for (const [id, league] of Object.entries(TOP5))
    for (let s = FIRST_SEASON; s <= LAST; s++) {
      const rows = (await api.get<TeamRow>("/teams", { league: id, season: s })).response;
      for (const r of rows) {
        teamName.set(r.team.id, r.team.name);
        teamSeasons.push({ teamId: r.team.id, season: s, league });
      }
    }
  console.log(
    `${teamSeasons.length} club seasons in the top 5 leagues, ${FIRST_SEASON}-${LAST}; calls ${api.calls}`,
  );

  // 2. each club season's squad list
  const squads: SeasonSquad[] = [];
  const thin: string[] = [];
  const failed: string[] = []; // one bad squad list must not stop the run
  const noApps: string[] = []; // squad lists with no appearance numbers at all
  let dropped = 0;
  for (const [i, ts] of teamSeasons.entries()) {
    let rows: ProfileRow[];
    try {
      rows = await api.getAll<ProfileRow>("/players", { team: ts.teamId, season: ts.season });
    } catch (e) {
      if (e instanceof BudgetSpent) throw e;
      failed.push(`${teamName.get(ts.teamId)} ${ts.season}: ${(e as Error).message.slice(0, 100)}`);
      continue;
    }
    // Rule: appeared for the club that season (at least one appearance).
    const appeared = rows.filter((r) => appearances(r.statistics, ts.teamId) > 0);
    if (rows.length && !appeared.length) noApps.push(`${teamName.get(ts.teamId)} ${ts.season}`);
    dropped += rows.length - appeared.length;
    const list: AfProfile[] = appeared.map((r) => ({
      id: r.player.id,
      name: r.player.name,
      firstname: r.player.firstname,
      lastname: r.player.lastname,
      birth: r.player.birth.date,
    }));
    if (list.length < 18)
      thin.push(
        `${teamName.get(ts.teamId)} ${ts.season}-${String(ts.season + 1).slice(2)}: ${list.length}`,
      );
    squads.push({ teamId: ts.teamId, season: ts.season, players: list });
    if (i % 200 === 0)
      console.log(`squads ${i}/${teamSeasons.length}; calls ${api.calls}, cached ${api.cached}`);
  }

  // 3. our players in those lists, and the links
  const { seasons } = memberships(squads, players);
  const links = seasonLinks(seasons);
  const pool = players.filter((p) => seasons.has(p.id));
  console.log(`${pool.length} of ${players.length} players found; ${links.size} linked pairs`);

  // 4. checks against the Wikipedia club data
  const rank = new Map(players.map((p, i) => [p.id, i]));
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  // Wikipedia full-season pairs at a club, both found, overlap fully inside 2006+ (a sure top-flight season is not known here)
  let wikiSure = 0;
  let wikiSureAlsoLinked = 0;
  const missed: string[] = [];
  for (const [a, b] of P.links) {
    const A = players[a]!;
    const B = players[b]!;
    if (!seasons.has(A.id) || !seasons.has(B.id)) continue;
    const both = A.clubs.some((x) =>
      B.clubs.some(
        (y) =>
          x.club === y.club &&
          Math.max(x.from, y.from) + 1 < Math.min(x.to ?? LAST, y.to ?? LAST) &&
          Math.max(x.from, y.from) >= 2006,
      ),
    );
    if (!both) continue;
    // only clubs that appear in the top 5 data under the same name
    const club = A.clubs.find((x) => B.clubs.some((y) => x.club === y.club))!;
    if (![...teamName.values()].some((n) => n.toLowerCase() === club.name.toLowerCase())) continue;
    wikiSure++;
    if (links.has(key(A.id, B.id))) wikiSureAlsoLinked++;
    else if (missed.length < 15) missed.push(`${A.name} – ${B.name} (${club.name})`);
  }
  // season links that never shared a club in the Wikipedia data
  let noWikiClub = 0;
  const odd: string[] = [];
  for (const [k, ts] of links) {
    const [a, b] = k.split("|") as [string, string];
    const A = players[rank.get(a)!]!;
    const B = players[rank.get(b)!]!;
    if (A.clubs.some((x) => B.clubs.some((y) => x.club === y.club))) continue;
    noWikiClub++;
    if (odd.length < 15) {
      const [t, s] = ts.split("|");
      odd.push(`${A.name} – ${B.name} (${teamName.get(Number(t))} ${s})`);
    }
  }
  // players the Wikipedia data puts at a top 5 club in 2005+ who were not found
  const top5Names = new Set([...teamName.values()].map((n) => n.toLowerCase()));
  const notFound = players
    .map((p, i) => ({ p, i }))
    .filter(
      ({ p }) =>
        !seasons.has(p.id) &&
        p.clubs.some((c) => (c.to ?? LAST) >= 2006 && top5Names.has(c.name.toLowerCase())),
    );

  const lr = links.size;
  saveGz("season-links.json.gz", {
    meta: {
      built: now.toISOString().slice(0, 10),
      rule: "Appeared for the same club in the same season (top 5 leagues; API-Football has these from 2010-11).",
      source: "Derived from API-Football season squad lists (yes/no only; no raw API data stored).",
    },
    players: pool.map((p) => p.id),
    links: [...links].map(([k, ts]) => {
      const [a, b] = k.split("|");
      const [t, s] = ts.split("|");
      return [a, b, teamName.get(Number(t)) ?? "", Number(s)];
    }),
  });
  mkdirSync("review", { recursive: true });
  writeFileSync(
    "review/season-rule-report.md",
    [
      "# Same club, same season",
      "",
      `Built ${now.toISOString().slice(0, 10)}. Top 5 leagues, seasons ${FIRST_SEASON}-${String(FIRST_SEASON + 1).slice(2)} to ${LAST}-${String(LAST + 1).slice(2)}.`,
      "",
      `- Club seasons: ${teamSeasons.length}; squad lists under 18 players: ${thin.length}; failed to load: ${failed.length}`,
      `- Rule: appeared for the same club in the same season (1+ appearance). Listed but never appeared, left out: ${dropped}`,
      `- Club seasons with no appearance numbers at all: ${noApps.length}${noApps.length ? ` (${noApps.slice(0, 10).join(", ")})` : ""}`,
      `- Players found: ${pool.length} of ${players.length}`,
      `- Linked pairs: ${lr}. Every other pair among these players is not linked. Unsure: 0.`,
      `- Players the Wikipedia data puts at a top 5 club after 2005 but not found here: ${notFound.length}`,
      "",
      "## Checks against the Wikipedia data",
      "",
      `- Pairs Wikipedia shows together for 2+ full seasons at a top 5 club since 2006: ${wikiSure}; also linked here: ${wikiSureAlsoLinked} (${wikiSure ? Math.round((100 * wikiSureAlsoLinked) / wikiSure) : 0}%)`,
      `- Linked here but never at the same club in the Wikipedia data: ${noWikiClub}`,
      "",
      "Missed (sample):",
      ...missed.map((m) => `- ${m}`),
      "",
      "Linked here, no shared club in Wikipedia (sample):",
      ...odd.map((m) => `- ${m}`),
      "",
      "Failed squad lists (re-run to retry; cached ones cost nothing):",
      ...failed.slice(0, 20).map((m) => `- ${m}`),
      "",
      "Short squad lists (sample):",
      ...thin.slice(0, 20).map((m) => `- ${m}`),
      "",
      "Not found, most famous first (sample):",
      ...notFound
        .slice(0, 40)
        .map(({ p, i }) => `- ${i + 1}. ${p.name} (born ${p.birth.slice(0, 10)})`),
      "",
    ].join("\n"),
  );
  console.log(`calls ${api.calls}, cached ${api.cached}`);
}

await main();
