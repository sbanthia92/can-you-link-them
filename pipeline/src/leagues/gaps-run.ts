/**
 * Report only: does API-Football have the missing club seasons when asked club
 * by club? Turkey 2010-11 (the league list is empty) and Estrela da Amadora
 * 2023-24 to 2025-26 (maybe under another club id). About 60 calls.
 * Prints to the log; changes no game data. Needs API_FOOTBALL_KEY.
 */
import { ApiFootball } from "../apifootball/client";
import type { PlayerRow } from "./coverage";
import { checkClubSeason, seasonLabel } from "./coverage";
import { TURKEY_2010, findClubs } from "./gaps";

interface TeamRow {
  team: { id: number; name: string };
}
const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
const teams = async (params: Record<string, string>) =>
  (await api.get<TeamRow>("/teams", params)).response.map((r) => r.team);

async function show(team: { id: number; name: string }, league: number, season: number) {
  const rows = await api.getAll<PlayerRow>("/players", { team: team.id, season });
  const c = checkClubSeason(team.name, team.id, league, season, rows);
  console.log(
    `${team.name} (id ${team.id}) ${seasonLabel(season)}: ${c.status}, ` +
      `${c.listed} listed, ${c.played} played, ${c.games} league games covered`,
  );
}

console.log("== Turkey 2010-11 ==");
const turkish = await teams({ country: "Turkey" });
console.log(`${turkish.length} Turkish clubs in the API`);
for (const parts of TURKEY_2010) {
  const found = findClubs(turkish, parts);
  if (!found.length) console.log(`${parts[0]}: club not found`);
  for (const t of found) await show(t, 203, 2010);
}

console.log("== Estrela da Amadora ==");
for (const t of findClubs(await teams({ search: "Estrela" }), ["estrela"]))
  for (const season of [2023, 2024, 2025]) await show(t, 94, season);
console.log(`API calls: ${api.calls}`);
