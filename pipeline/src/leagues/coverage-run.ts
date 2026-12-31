/**
 * Report only: how complete is API-Football for Portugal, the Netherlands
 * and Turkey, 2010-11 on, next to Serie A? Changes no game data and commits nothing.
 * Needs API_FOOTBALL_KEY. Writes the report to REPORT (default: league-coverage.md).
 */
import { writeFileSync } from "node:fs";
import { ApiFootball } from "../apifootball/client";
import { FIRST_SEASON, clubSeasonOf } from "../apifootball/season";
import type { ClubSeason, League, PlayerRow } from "./coverage";
import { BASELINE, NEW_LEAGUES, checkClubSeason, leagueAnswer, leagueReport } from "./coverage";

const now = new Date().toISOString().slice(0, 10);
/** The last finished season: the one in play is never complete. */
const LAST = clubSeasonOf(now) - 1;
const seasons = Array.from({ length: LAST - FIRST_SEASON + 1 }, (_, i) => FIRST_SEASON + i);

/** "Türkiye" and "Turkey" both start with "tur". */
const start = (s = "") => s.normalize("NFD").replace(/\p{M}/gu, "").slice(0, 3).toLowerCase();

async function check(api: ApiFootball, league: League) {
  const info = (
    await api.get<{ league: { name: string }; country: { name: string } }>("/leagues", {
      id: league.id,
    })
  ).response[0];
  if (
    start(info?.league.name) !== start(league.name) ||
    start(info?.country.name) !== start(league.country)
  )
    throw new Error(`League ${league.id} is ${info?.league.name} (${info?.country.name})`);
  const checked: ClubSeason[] = [];
  for (const season of seasons) {
    const teams = await api.get<{ team: { id: number; name: string } }>("/teams", {
      league: league.id,
      season,
    });
    for (const { team } of teams.response) {
      const rows = await api.getAll<PlayerRow>("/players", { team: team.id, season });
      checked.push(checkClubSeason(team.name, team.id, league.id, season, rows));
    }
    console.log(`${league.name} ${season}: ${teams.response.length} clubs, ${api.calls} calls`);
  }
  return {
    answer: leagueAnswer(league, seasons, checked),
    detail: leagueReport(league, seasons, checked),
  };
}

const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
const parts: { answer: string; detail: string }[] = [];
for (const league of [...NEW_LEAGUES, BASELINE]) parts.push(await check(api, league));
writeFileSync(
  process.env.REPORT ?? "league-coverage.md",
  [
    "# Do we have Portugal, the Netherlands and Turkey from 2010-11?",
    "",
    ...parts.map((p) => p.answer),
    "",
    `Checked ${now} with API-Football. Serie A, already in the game, is here to compare.`,
    "Usable = at least 18 players with an appearance. A usable list can still miss a player.",
    "",
    ...parts.map((p) => p.detail),
    `API calls: ${api.calls} (cached: ${api.cached})`,
    "",
  ].join("\n"),
);
