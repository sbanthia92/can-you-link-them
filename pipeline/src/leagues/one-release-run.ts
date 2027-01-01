/**
 * Report only, prints to the log and changes no game data. About 1,900 calls:
 * 1. The 51 Spanish and French club seasons of 2005-10 no Wikipedia has: does
 *    API-Football have the squad?
 * 2. 2010-11 on: players FootballSquads names that API-Football lacks, in
 *    Portugal and the Netherlands (5 seasons) and, as a yardstick, the live
 *    data for England and Spain (1 season).
 * 3. Belgium and Scotland: is every club season there, 2010-11 on?
 * 4. The ids of the Dutch, Portuguese and Turkish super cups.
 * check-squads.json holds our player ids only, matched beforehand (GitHub's
 * machines can't read FootballSquads). Needs API_FOOTBALL_KEY.
 */
import { readFileSync } from "node:fs";
import { ApiFootball } from "../apifootball/client";
import { FIRST_SEASON, clubSeasonOf } from "../apifootball/season";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz } from "../wikidata/raw";
import type { ApiPlayer, Ours } from "./compare";
import type { ClubSeason, PlayerRow } from "./coverage";
import {
  LATER_LEAGUES,
  checkClubSeason,
  leagueAnswer,
  leagueReport,
  seasonLabel,
} from "./coverage";
import { findClubs, plain } from "./gaps";
import { bestClub, line } from "./match-clubs";

interface Squad {
  country: string;
  season: number;
  club: string;
  players: string[];
}
const file = JSON.parse(readFileSync(new URL("check-squads.json", import.meta.url), "utf8")) as {
  gaps: Squad[];
  since2010: Squad[];
};
const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
const player = new Map(loadGz<RawPlayer[]>("players.json.gz").map((p) => [p.id, p]));
const ours = (s: Squad): Ours[] =>
  s.players
    .map((id) => player.get(id)!)
    .map((p) => ({ name: p.name!, born: p.birth.slice(0, 10) }));

type Row = PlayerRow & { player: { name: string; birth: { date: string | null } } };
interface Team {
  id: number;
  name: string;
}
const teams = async (params: Record<string, string | number>): Promise<Team[]> =>
  (await api.get<{ team: Team }>("/teams", params)).response.map((r) => r.team);
async function withPlayers(t: Team, season: number): Promise<Team & { players: ApiPlayer[] }> {
  const rows = await api.getAll<Row>("/players", { team: t.id, season });
  const players = rows.map((r) => ({
    name: r.player.name,
    born: r.player.birth.date,
    played: checkClubSeason("", t.id, 0, season, [r]).played > 0,
  }));
  return { ...t, players };
}

/** One part failing must not lose the others. */
async function part(title: string, run: () => Promise<void>) {
  console.log(`== ${title} ==`);
  try {
    await run();
  } catch (e) {
    console.log(`FAILED: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}

await part("The 51 gaps, 2005-06 to 2009-10", async () => {
  const all = {
    Spain: await teams({ country: "Spain" }),
    France: await teams({ country: "France" }),
  };
  for (const s of file.gaps) {
    const label = `${s.country} ${seasonLabel(s.season)} ${s.club}`;
    const found = [];
    for (const t of findClubs(all[s.country as "Spain" | "France"], [plain(s.club)]))
      found.push(await withPlayers(t, s.season));
    const club = bestClub(ours(s), found);
    console.log(
      club ? line(`${label} (id ${club.id})`, ours(s), club.players) : `${label}: NO LIST`,
    );
  }
});

await part("Players missing since 2010-11", async () => {
  const league = { Portugal: 94, Netherlands: 88, England: 39, Spain: 140 } as Record<
    string,
    number
  >;
  const groups = new Map<string, Squad[]>();
  for (const s of file.since2010) {
    const k = `${s.country}|${s.season}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  for (const [k, squads] of groups) {
    const [country, season] = [k.split("|")[0]!, Number(k.split("|")[1])];
    const clubs = [];
    for (const t of await teams({ league: league[country]!, season }))
      clubs.push(await withPlayers(t, season));
    for (const s of squads) {
      const club = bestClub(ours(s), clubs);
      const label = `${country} ${seasonLabel(season)} ${s.club} = ${club?.name ?? "?"}`;
      console.log(club ? line(label, ours(s), club.players) : `${label}: NO LIST`);
    }
  }
});

const LAST = clubSeasonOf(new Date().toISOString().slice(0, 10)) - 1;
const seasons = Array.from({ length: LAST - FIRST_SEASON + 1 }, (_, i) => FIRST_SEASON + i);
for (const league of LATER_LEAGUES)
  await part(league.country, async () => {
    const checked: ClubSeason[] = [];
    for (const season of seasons)
      for (const t of await teams({ league: league.id, season }))
        checked.push(
          checkClubSeason(
            t.name,
            t.id,
            league.id,
            season,
            await api.getAll<Row>("/players", { team: t.id, season }),
          ),
        );
    console.log(leagueAnswer(league, seasons, checked));
    console.log(leagueReport(league, seasons, checked));
  });

await part("Super cups", async () => {
  for (const country of ["Netherlands", "Portugal", "Turkey"]) {
    const cups = await api.get<{ league: { id: number; name: string } }>("/leagues", {
      country,
      type: "cup",
    });
    console.log(
      `${country}: ${cups.response.map((c) => `${c.league.name} ${c.league.id}`).join(", ")}`,
    );
  }
});
console.log(`API calls: ${api.calls}`);
