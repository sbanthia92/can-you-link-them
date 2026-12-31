/**
 * Report only, prints to the log and changes no game data. About 700 calls:
 * 1. Turkey 2010-11: API-Football's player lists against FootballSquads.
 * 2. Estrela da Amadora 2023-24 to 2025-26: who played, from match line-ups.
 * 3. Every European country's top league: which seasons have player lists.
 * Needs API_FOOTBALL_KEY. FootballSquads pages are read one every 3 seconds.
 */
import { ApiFootball } from "../apifootball/client";
import type { ApiPlayer, MatchRow } from "./compare";
import { compare, competitions, fsRows, playedInMatches } from "./compare";
import type { PlayerRow } from "./coverage";
import { checkClubSeason, seasonLabel } from "./coverage";

const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
const FS = process.env.FS_BASE ?? "https://footballsquads.hosting7.idnet.net";
const pause = Number(process.env.FS_GAP_MS ?? 3000);
async function squad(path: string) {
  await new Promise((r) => setTimeout(r, pause));
  const res = await fetch(`${FS}/${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  const rows = fsRows(await res.text());
  if (rows.length < 15) throw new Error(`only ${rows.length} players read from ${path}`);
  return rows;
}
type Row = PlayerRow & { player: { name: string; birth: { date: string | null } } };
const list = (team: number, season: number) => api.getAll<Row>("/players", { team, season });
const toPlayers = (rows: Row[], team: number, season: number): ApiPlayer[] =>
  rows.map((r) => ({
    name: r.player.name,
    born: r.player.birth.date,
    played: checkClubSeason("", team, 0, season, [r]).played > 0,
  }));
const say = (label: string, n: number, c: ReturnType<typeof compare>) =>
  console.log(
    `${label}: FootballSquads ${n}, played ${c.played.length}, no games in API ${c.unused.length}, ` +
      `not in API ${c.missing.length}${c.missing.length ? ` (${c.missing.join("; ")})` : ""}`,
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
  const clubs: [number, string][] = [
    [998, "trabzon"],
    [611, "fener"],
    [1003, "bursa"],
    [1008, "gaziantep"],
    [549, "besiktas"],
    [1001, "kayseri"],
    [3572, "eskise"],
    [645, "gala"],
    [1000, "karabuk"],
    [3598, "manisa"],
    [1005, "antalya"],
    [564, "istanbb"],
    [1010, "ankgucu"],
    [997, "gencler"],
    [1002, "sivas"],
    [11105, "bucaspor"],
    [607, "konya"],
    [1004, "kasim"],
  ];
  for (const [id, page] of clubs) {
    const rows = await list(id, 2010);
    const fs = await squad(`turkey/2010-2011/superl/${page}.htm`);
    say(page, fs.length, compare(fs, toPlayers(rows, id, 2010)));
    console.log(
      `  filed under: ${[...competitions(rows, id)].map(([k, n]) => `${k} ${n}`).join(", ")}`,
    );
  }
});

await part("Estrela da Amadora", async () => {
  for (const season of [2023, 2024, 2025]) {
    const fs = await squad(`portugal/${season}-${season + 1}/primeira/estrela.htm`);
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
    say(
      "  from line-ups",
      fs.length,
      compare(
        fs,
        p.names.map((name) => ({ name, born: null, played: true })),
      ),
    );
    say(
      '  "Estrela Calheta" list',
      fs.length,
      compare(fs, toPlayers(await list(28053, season), 28053, season)),
    );
  }
});

const EUROPE =
  "Albania Andorra Armenia Austria Azerbaidjan Azerbaijan Belarus Belgium Bosnia Bulgaria Croatia Cyprus Czech-Republic Denmark England Estonia Faroe-Islands Finland France Georgia Germany Gibraltar Greece Hungary Iceland Ireland Israel Italy Kazakhstan Kosovo Latvia Lithuania Luxembourg Macedonia Malta Moldova Montenegro Netherlands Northern-Ireland Norway Poland Portugal Romania Russia San-Marino Scotland Serbia Slovakia Slovenia Spain Sweden Switzerland Turkey Ukraine Wales".split(
    " ",
  );
await part("European leagues", async () => {
  interface LeagueRow {
    league: { id: number; name: string };
    country: { name: string };
    seasons: { year: number }[];
  }
  const all = (await api.get<LeagueRow>("/leagues", { type: "league" })).response;
  const names = new Set(all.map((l) => l.country.name));
  console.log(`Countries not found: ${EUROPE.filter((c) => !names.has(c)).join(", ") || "none"}`);
  for (const country of EUROPE.filter((c) => names.has(c))) {
    // the API gives a country's top league its lowest id; the name is printed to check
    const top = all.filter((l) => l.country.name === country);
    top.sort((a, b) => a.league.id - b.league.id);
    const { league, seasons } = top[0]!;
    // the league's own list can be empty while its clubs have players (Turkey 2010-11): ask 2 clubs
    const teams = (
      await api.get<{ team: { id: number } }>("/teams", { league: league.id, season: 2012 })
    ).response.slice(0, 2);
    const cells: string[] = [];
    for (const season of [2005, 2007, 2009, 2010, 2011]) {
      let players = (await api.get<Row>("/players", { league: league.id, season })).response.length;
      for (const t of teams)
        if (!players)
          players = (await api.get<Row>("/players", { team: t.team.id, season })).response.length;
      cells.push(`${seasonLabel(season)} ${players ? "yes" : "no"}`);
    }
    const first = Math.min(...seasons.map((s) => s.year));
    console.log(
      `${country}, ${league.name} [${league.id}], season list from ${first}: ${cells.join(", ")}`,
    );
  }
});
console.log(`API calls: ${api.calls}`);
