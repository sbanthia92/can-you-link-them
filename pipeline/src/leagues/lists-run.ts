/**
 * Report only, prints to the log and changes no game data. About 700 calls:
 * 1. Turkey 2010-11 and Estrela da Amadora 2023-24 to 2025-26: are the players
 *    FootballSquads names in API-Football? squad-ids.json holds our player ids
 *    only, matched beforehand (GitHub's machines can't read that site).
 * 2. Before 2010-11: are API-Football's lists full? A sample of 6 clubs a league.
 * Needs API_FOOTBALL_KEY.
 */
import { readFileSync } from "node:fs";
import { ApiFootball } from "../apifootball/client";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz } from "../wikidata/raw";
import type { ApiPlayer, MatchRow, Ours } from "./compare";
import { compare, competitions, playedInMatches } from "./compare";
import type { PlayerRow } from "./coverage";
import { checkClubSeason, middle, seasonLabel } from "./coverage";

const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
const squads = JSON.parse(
  readFileSync(new URL("squad-ids.json", import.meta.url), "utf8"),
) as Record<string, string[]>;
const player = new Map(loadGz<RawPlayer[]>("players.json.gz").map((p) => [p.id, p]));
const ours = (key: string): Ours[] =>
  squads[key]!.map((id) => player.get(id)!).map((p) => ({
    name: p.name!,
    born: p.birth.slice(0, 10),
  }));

type Row = PlayerRow & { player: { name: string; birth: { date: string | null } } };
const list = (team: number, season: number) => api.getAll<Row>("/players", { team, season });
const toPlayers = (rows: Row[], team: number, season: number): ApiPlayer[] =>
  rows.map((r) => ({
    name: r.player.name,
    born: r.player.birth.date,
    played: checkClubSeason("", team, 0, season, [r]).played > 0,
  }));
const say = (label: string, c: ReturnType<typeof compare>) =>
  console.log(
    `${label}: played ${c.played.length}, no games ${c.unused.length} (${c.unused.join("; ")}), ` +
      `not in API ${c.missing.length} (${c.missing.join("; ")})`,
  );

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

await part("Turkey 2010-11", async () => {
  const clubs: Record<string, number> = {
    trabzon: 998,
    fener: 611,
    bursa: 1003,
    gaziantep: 1008,
    besiktas: 549,
    kayseri: 1001,
    eskise: 3572,
    gala: 645,
    karabuk: 1000,
    manisa: 3598,
    antalya: 1005,
    istanbb: 564,
    ankgucu: 1010,
    gencler: 997,
    sivas: 1002,
    bucaspor: 11105,
    konya: 607,
    kasim: 1004,
  };
  for (const [club, id] of Object.entries(clubs)) {
    const rows = await list(id, 2010);
    say(club, compare(ours(`${club} 2010`), toPlayers(rows, id, 2010)));
    console.log(
      `  filed under: ${[...competitions(rows, id)].map(([k, n]) => `${k} ${n}`).join(", ")}`,
    );
  }
});

await part("Estrela da Amadora", async () => {
  for (const season of [2023, 2024, 2025]) {
    const fs = ours(`estrela ${season}`);
    const ids = (
      await api.get<{ fixture: { id: number } }>("/fixtures", { team: 15130, season })
    ).response.map((f) => f.fixture.id);
    const matches: MatchRow[] = [];
    for (let i = 0; i < ids.length; i += 20)
      matches.push(
        ...(await api.get<MatchRow>("/fixtures", { ids: ids.slice(i, i + 20).join("-") })).response,
      );
    const p = playedInMatches(matches, 15130);
    console.log(
      `${seasonLabel(season)}: ${p.matches} games, ${p.withPlayers} with players, ${p.names.length} played`,
    );
    const inMatches = p.names.map((name) => ({ name, born: null, played: true }));
    say("  from line-ups", compare(fs, inMatches));
    const calheta = toPlayers(await list(28053, season), 28053, season);
    say('  "Estrela Calheta" list', compare(fs, calheta));
  }
});

await part("Before 2010-11", async () => {
  /** League id → name; clubs come from the league's 2011-12 list. */
  const leagues: [number, string][] = [
    [39, "England"],
    [140, "Spain"],
    [135, "Italy"],
    [78, "Germany"],
    [61, "France"],
    [94, "Portugal"],
    [88, "Netherlands"],
    [203, "Turkey"],
    [144, "Belgium"],
    [179, "Scotland"],
    [197, "Greece"],
    [218, "Austria"],
    [119, "Denmark"],
    [333, "Ukraine"],
  ];
  for (const [id, name] of leagues) {
    const teams = (
      await api.get<{ team: { id: number; name: string } }>("/teams", { league: id, season: 2011 })
    ).response.slice(0, 6);
    for (const season of [2005, 2007, 2009, 2010]) {
      const c = [];
      for (const { team } of teams)
        c.push(checkClubSeason(team.name, team.id, id, season, await list(team.id, season)));
      console.log(
        `${name} ${seasonLabel(season)}: ${c.filter((x) => x.status === "ok").length} of ${c.length} clubs full; ` +
          `middle club ${middle(c.map((x) => x.listed))} listed, ${middle(c.map((x) => x.played))} played, ` +
          `${middle(c.map((x) => x.games))} league games covered`,
      );
    }
  }
});
console.log(`API calls: ${api.calls}`);
