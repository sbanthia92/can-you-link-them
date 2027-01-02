/**
 * Teammates = appeared for the same club in the same season (top 5 leagues,
 * 2010-11 on; API-Football's squad lists start there). Pulls every top 5 club
 * season's player list, keeps players with 1+ appearance, finds them in the
 * Wikidata player list, and links every pair in the same club season.
 * Past seasons come from the Actions cache; the current season is always
 * fetched again, so a re-run picks up new appearances and signings.
 * Commits only raw/season-links.json.gz (derived), review/season-rule-report.md and
 * the game pack in apps/web/public/data (who appeared for each club season).
 * Needs API_FOOTBALL_KEY. Run: AF_STEP=season.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz, saveGz } from "../wikidata/raw";
import type { Build } from "./changes";
import { changesMarkdown, diffBuilds } from "./changes";
import { ApiFootball, BudgetSpent } from "./client";
import type { RightDetails } from "./details";
import { DetailsCollector, correctDetails, fillDetails, withFallback } from "./details";
import { displayName } from "./display-names";
import { publishPack, squadsFrom } from "./publish";
import type { AfProfile } from "./names";
import type {
  FixtureRow,
  MissingPlayer,
  RightPlayer,
  SeasonSquad,
  SeasonStat,
  WrongClub,
} from "./season";
import {
  FIRST_SEASON,
  MOVED_IDS,
  TOP5,
  addMissingPlayers,
  appearancesBySeason,
  dropWrongClubs,
  editionSeasons,
  giveToRightPlayer,
  memberships,
  seasonLinks,
} from "./season";

const CACHE = process.env.AF_CACHE ?? ".cache/apifootball";
const now = new Date();
/** Start year of the season in play: July on is the new season. */
const LAST = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const label = (s: number) => `${s}-${String(s + 1).slice(2)}`;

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
    nationality?: string | null;
  };
  statistics?: SeasonStat[];
}

async function main() {
  const api = ApiFootball.fromEnv(CACHE);
  // Wikidata's player list: ids, names, birth dates and fame (Wikipedia language count).
  // Players it lacks, or has with a wrong name or birth date, come from raw/right-players.json.
  const right = JSON.parse(readFileSync("raw/right-players.json", "utf8")) as (RawPlayer &
    RightPlayer)[];
  const fixed = new Set(right.map((p) => p.id));
  const players = [
    ...loadGz<RawPlayer[]>("players.json.gz").filter((p) => !fixed.has(p.id)),
    ...right,
  ]
    .filter(
      (p): p is RawPlayer & { name: string } => !!p.name && /^\d{4}-\d{2}-\d{2}/.test(p.birth),
    )
    .sort((a, b) => b.sitelinks - a.sitelinks);

  // 1. clubs in each top 5 league season
  const teamName = new Map<number, string>();
  const teamSeasons: { teamId: number; season: number }[] = [];
  for (const id of Object.keys(TOP5))
    for (let s = FIRST_SEASON; s <= LAST; s++) {
      const rows = (await api.get<TeamRow>("/teams", { league: id, season: s }, s === LAST))
        .response;
      for (const r of rows) {
        teamName.set(r.team.id, r.team.name);
        teamSeasons.push({ teamId: r.team.id, season: s });
      }
    }
  console.log(`${teamSeasons.length} club seasons, ${label(FIRST_SEASON)} to ${label(LAST)}`);

  // 2. Club World Cup and super cup dates, to count those games in their real season.
  // Recent editions are asked again (fixtures get dates and new entrants).
  const fixtures: FixtureRow[] = [];
  for (const league of MOVED_IDS)
    for (let s = FIRST_SEASON; s <= LAST; s++)
      fixtures.push(
        ...(await api.get<FixtureRow>("/fixtures", { league, season: s }, s >= LAST - 1)).response,
      );
  const editions = editionSeasons(fixtures);
  const inTop5 = new Set(teamSeasons.map((ts) => `${ts.teamId}|${ts.season}`));
  console.log(`${fixtures.length} cup games, ${editions.size} club editions dated`);

  // 3. each club season's players who appeared at least once
  const squads: SeasonSquad[] = [];
  // players whose cup games belong to another season of the same club: "team|season" → players
  const movedIn = new Map<string, Map<number, { p: AfProfile; from: number }>>();
  const details = new DetailsCollector(); // nationality and position for search results
  const failed: string[] = []; // one bad list must not stop the run
  const noApps: string[] = []; // lists with no appearance numbers at all
  let dropped = 0;
  for (const [i, ts] of teamSeasons.entries()) {
    let rows: ProfileRow[];
    try {
      rows = await api.getAll<ProfileRow>(
        "/players",
        { team: ts.teamId, season: ts.season },
        ts.season === LAST,
      );
    } catch (e) {
      if (e instanceof BudgetSpent) throw e;
      failed.push(
        `${teamName.get(ts.teamId)} ${label(ts.season)}: ${(e as Error).message.slice(0, 100)}`,
      );
      continue;
    }
    const profileOf = (r: ProfileRow): AfProfile => ({
      id: r.player.id,
      name: r.player.name,
      firstname: r.player.firstname,
      lastname: r.player.lastname,
      birth: r.player.birth.date,
    });
    const list: AfProfile[] = [];
    let any = false;
    for (const r of rows) {
      const bySeason = appearancesBySeason(r.statistics, ts.teamId, ts.season, editions);
      if (!bySeason.size) {
        dropped++;
        continue;
      }
      details.add(r.player.id, ts.season, r.player.nationality ?? null, r.statistics);
      for (const s of bySeason.keys()) {
        if (s === ts.season) {
          list.push(profileOf(r));
          any = true;
        } else if (inTop5.has(`${ts.teamId}|${s}`)) {
          const k = `${ts.teamId}|${s}`;
          const m = movedIn.get(k) ?? new Map();
          movedIn.set(k, m.set(r.player.id, { p: profileOf(r), from: ts.season }));
        }
      }
    }
    if (rows.length && !any) noApps.push(`${teamName.get(ts.teamId)} ${label(ts.season)}`);
    squads.push({ teamId: ts.teamId, season: ts.season, players: list });
    if (i % 200 === 0)
      console.log(`lists ${i}/${teamSeasons.length}; calls ${api.calls}, cached ${api.cached}`);
  }
  // cup games filed under another season join that season's list
  const movedNotes: string[] = []; // players a moved cup game adds to a club season
  for (const sq of squads) {
    const extra = movedIn.get(`${sq.teamId}|${sq.season}`);
    if (!extra) continue;
    const have = new Set(sq.players.map((p) => p.id));
    for (const [id, { p, from }] of extra)
      if (!have.has(id)) {
        sq.players.push(p);
        movedNotes.push(
          `${p.name}: ${teamName.get(sq.teamId)} ${label(sq.season)} (cup games the API files under ${label(from)})`,
        );
      }
  }
  const appearedIds = new Set(squads.flatMap((s) => s.players.map((p) => p.id)));

  // 4. our players in those lists, and the links
  const { apiId, seasons, why } = memberships(squads, players);
  // records matched to the wrong person go to the right one
  const moved = giveToRightPlayer(seasons, apiId, right);
  console.log(`${moved} players' seasons given to the right person`);
  // club seasons the API gets wrong, checked against Wikipedia
  const wrong = JSON.parse(readFileSync("raw/wrong-clubs.json", "utf8")) as WrongClub[];
  const wrongDropped = dropWrongClubs(seasons, wrong, teamName);
  console.log(`${wrongDropped} wrong club seasons taken out`);
  // club seasons the API leaves out, each proven on Wikipedia
  const missing = JSON.parse(readFileSync("raw/missing-players.json", "utf8")) as MissingPlayer[];
  const extra = addMissingPlayers(
    seasons,
    missing,
    teamSeasons,
    teamName,
    new Set(players.map((p) => p.id)),
  );
  console.log(`${extra.added} missing club seasons added; ${extra.unknown.length} lines not used`);
  const links = seasonLinks(seasons);
  const pool = players.filter((p) => seasons.has(p.id));
  // names to show: odd Wikidata labels cleaned, or API-Football's name if still wrong
  const profile = new Map<number, AfProfile>();
  for (const sq of squads) for (const p of sq.players) profile.set(p.id, p);
  const nameFixes: string[] = [];
  const shown = new Map<string, string>();
  for (const p of pool) {
    const api = apiId.has(p.id) ? profile.get(apiId.get(p.id)!) : undefined;
    const r = displayName(p.name, api);
    shown.set(p.id, r.name);
    if (r.why) nameFixes.push(`- ${p.id}: "${p.name}" -> "${r.name}" (${r.why})`);
  }
  // names and nationalities the sources get wrong, put right last
  const rightDetails = JSON.parse(readFileSync("raw/right-details.json", "utf8")) as RightDetails[];
  const shownPlayers = correctDetails(
    fillDetails(
      pool.map((p) => ({
        id: p.id,
        name: shown.get(p.id)!,
        fame: p.sitelinks,
        ...withFallback(details.get(apiId.get(p.id)), p.position),
      })),
      missing,
      apiId,
    ),
    rightDetails,
  );
  for (const p of shownPlayers) {
    const was = shown.get(p.id)!;
    if (p.name !== was)
      nameFixes.push(`- ${p.id}: "${was}" -> "${p.name}" (raw/right-details.json)`);
  }
  console.log(`${pool.length} players found; ${links.size} linked pairs`);
  // sanity check: famous recent players not found (a matching problem would show here)
  const notFound = players
    .filter(
      (p) => !seasons.has(p.id) && p.birth >= "1975" && /same last name/.test(why.get(p.id) ?? ""),
    )
    .slice(0, 60);

  // the last build, to log who was added and removed
  let prev: Build | null = null;
  try {
    prev = loadGz<Build>("season-links.json.gz");
  } catch {
    console.log("No earlier build found: every player counts as added.");
  }
  const out = {
    meta: {
      built: now.toISOString().slice(0, 10),
      rule: "Teammates = appeared for the same club in the same season (top 5 leagues, 2010-11 on).",
      source:
        "Derived from API-Football season player lists (yes/no only; no raw API data stored) and Wikidata (CC0).",
    },
    // most famous first: [Wikidata id, name, Wikipedia language count]
    players: shownPlayers.map((p) => [p.id, p.name, p.fame]),
    // [id, id, club, first season shared (start year)]
    links: [...links].map(([k, ts]) => {
      const [a, b] = k.split("|");
      const [t, s] = ts.split("|");
      return [a, b, teamName.get(Number(t)) ?? "", Number(s)];
    }),
  };
  saveGz("season-links.json.gz", out);
  // the game pack the website serves (club seasons; much smaller than the pair list)
  const published = publishPack(
    "../apps/web/public/data",
    now.toISOString().slice(0, 10),
    shownPlayers,
    squadsFrom(seasons, teamName),
  );
  console.log(`Game pack ${published.manifest.file}: ${published.changed ? "new" : "no change"}`);
  mkdirSync("review", { recursive: true });
  const changes = diffBuilds(prev, out as unknown as Build);
  const changesMd = changesMarkdown(changes, now.toISOString().slice(0, 10));
  writeFileSync("review/changes.md", changesMd);
  writeFileSync(
    "review/name-fixes.md",
    [
      "# Player names changed for the game",
      "",
      "Wikidata names with odd characters are cleaned; names that still look wrong use API-Football's name.",
      "",
      ...(nameFixes.length ? nameFixes : ["None."]),
      "",
    ].join("\n"),
  );
  console.log(changesMd);
  // every well-known player not found, with the reason, to check matching by hand
  const csv = (v: string) => `"${v.replace(/"/g, '""')}"`;
  writeFileSync(
    "review/not-found.csv",
    [
      "qid,name,birth,languages,why",
      ...players
        .filter((p) => !seasons.has(p.id) && p.sitelinks >= 30 && p.birth >= "1975")
        .map((p) =>
          [p.id, csv(p.name), p.birth.slice(0, 10), p.sitelinks, csv(why.get(p.id) ?? "?")].join(
            ",",
          ),
        ),
    ].join("\n") + "\n",
  );
  writeFileSync(
    "review/season-rule-report.md",
    [
      "# Teammates: appeared for the same club in the same season",
      "",
      `Built ${now.toISOString().slice(0, 10)}. Top 5 leagues, ${label(FIRST_SEASON)} to ${label(LAST)} (current season fetched fresh).`,
      "",
      `- Club seasons: ${teamSeasons.length}; lists that failed to load: ${failed.length}; with no appearance numbers: ${noApps.length}`,
      `- Players who appeared: ${appearedIds.size}; listed but never appeared (left out): ${dropped}`,
      `- Found in the Wikidata player list: ${pool.length} of ${appearedIds.size}`,
      `- Linked pairs: ${links.size}. Every other pair is not linked. Unsure: 0.`,
      `- Players added to a club season only by Club World Cup or super cup games the API files under another season: ${movedNotes.length}`,
      `- Club seasons taken out because the player wasn't at the club (raw/wrong-clubs.json): ${wrongDropped}`,
      `- Club seasons added because the API leaves the player out (raw/missing-players.json): ${extra.added}`,
      `- Lines in that file not used (club or player not found): ${extra.unknown.join("; ") || "none"}`,
      `- API calls this run: ${api.calls} (cached: ${api.cached})`,
      "",
      "Players added to a club season by its Club World Cup or super cup games (first 30):",
      ...movedNotes.slice(0, 30).map((m) => `- ${m}`),
      "",
      "Failed lists (a re-run retries them):",
      ...failed.slice(0, 20).map((m) => `- ${m}`),
      "",
      "Lists with no appearance numbers:",
      ...noApps.slice(0, 20).map((m) => `- ${m}`),
      "",
      "Most famous players not found whose last name is in API-Football (check for matching problems):",
      ...notFound.map(
        (p) =>
          `- ${p.name} (born ${p.birth.slice(0, 10)}, ${p.sitelinks} languages): ${why.get(p.id) ?? "?"}`,
      ),
      "",
    ].join("\n"),
  );
}

await main();
