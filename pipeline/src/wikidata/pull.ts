/**
 * Pull raw football data from Wikidata into pipeline/raw.
 * Needs the internet: run it in GitHub Actions (see .github/workflows/data-pull.yml).
 */
import { writeFileSync } from "node:fs";
import { playerDetailsQuery, playersQuery, stintsQuery, teamsQuery } from "./queries";
import type { RawPlayer, RawStint, RawTeam } from "./raw";
import { RAW_DIR, saveGz } from "./raw";
import { chunk, entityId, isItemId, list, runQuery, val } from "./sparql";
import { pullSpotCheck } from "./wikipedia";

const MIN_SITELINKS = 5;
const FIRST_BIRTH_YEAR = 1955; // players still active in 1990
const LAST_BIRTH_YEAR = new Date().getUTCFullYear() - 14;
const pause = () => new Promise((r) => setTimeout(r, 500));

async function pullPlayerIds(): Promise<Map<string, { sitelinks: number; birth: string }>> {
  const out = new Map<string, { sitelinks: number; birth: string }>();
  for (let y = FIRST_BIRTH_YEAR; y <= LAST_BIRTH_YEAR; y += 2) {
    const rows = await runQuery(playersQuery(y, y + 2, MIN_SITELINKS));
    for (const b of rows) {
      const id = entityId(val(b, "p")!);
      if (!out.has(id)) out.set(id, { sitelinks: Number(val(b, "n")), birth: val(b, "birth")! });
    }
    console.log(`players born ${y}-${y + 1}: ${rows.length} (total ${out.size})`);
    await pause();
  }
  return out;
}

async function pullPlayers(ids: Map<string, { sitelinks: number; birth: string }>) {
  const players: RawPlayer[] = [];
  for (const batch of chunk([...ids.keys()], 300)) {
    for (const b of await runQuery(playerDetailsQuery(batch))) {
      const id = entityId(val(b, "p")!);
      const base = ids.get(id)!;
      players.push({
        id,
        name: val(b, "name") ?? null,
        sitelinks: base.sitelinks,
        birth: base.birth.slice(0, 10),
        nationality: val(b, "sportCountry") ?? val(b, "citizenship") ?? null,
        position: val(b, "position") ?? null,
      });
    }
    console.log(`player details: ${players.length}/${ids.size}`);
    await pause();
  }
  return players;
}

async function pullStints(ids: string[]): Promise<RawStint[]> {
  const byStatement = new Map<string, RawStint>();
  for (const batch of chunk(ids, 150)) {
    for (const b of await runQuery(stintsQuery(batch))) {
      const st = val(b, "st")!;
      // Skip duplicate rows and "unknown value" teams, which have no item id.
      if (byStatement.has(st) || !isItemId(entityId(val(b, "team")!))) continue;
      const sp = val(b, "startP");
      const ep = val(b, "endP");
      byStatement.set(st, {
        player: entityId(val(b, "p")!),
        team: entityId(val(b, "team")!),
        start: val(b, "start")?.slice(0, 10) ?? null,
        startPrecision: sp ? Number(sp) : null,
        end: val(b, "end")?.slice(0, 10) ?? null,
        endPrecision: ep ? Number(ep) : null,
        acquisition: val(b, "acq") ? entityId(val(b, "acq")!) : null,
      });
    }
    console.log(`stints: ${byStatement.size}`);
    await pause();
  }
  return [...byStatement.values()];
}

async function pullTeams(ids: string[]): Promise<RawTeam[]> {
  const teams: RawTeam[] = [];
  for (const batch of chunk(ids, 150)) {
    for (const b of await runQuery(teamsQuery(batch))) {
      teams.push({
        id: entityId(val(b, "team")!),
        name: val(b, "name") ?? null,
        sitelinks: Number(val(b, "sitelinks") ?? 0),
        types: list(b, "types"),
        leagues: list(b, "leagues"),
        countries: list(b, "countries"),
        partOf: list(b, "partOfs"),
        replaces: list(b, "replacesAll"),
        replacedBy: list(b, "replacedByAll"),
      });
    }
    console.log(`teams: ${teams.length}/${ids.length}`);
    await pause();
  }
  return teams;
}

async function main() {
  const ids = await pullPlayerIds();
  const players = await pullPlayers(ids);
  const stints = await pullStints([...ids.keys()]);
  const teams = await pullTeams([...new Set(stints.map((s) => s.team))]);
  const spotCheck = await pullSpotCheck();

  saveGz("players.json.gz", players);
  saveGz("stints.json.gz", stints);
  saveGz("teams.json.gz", teams);
  saveGz("spotcheck.json.gz", spotCheck);
  const meta = {
    pulledAt: new Date().toISOString(),
    minSitelinks: MIN_SITELINKS,
    birthYears: [FIRST_BIRTH_YEAR, LAST_BIRTH_YEAR],
    counts: { players: players.length, stints: stints.length, teams: teams.length },
  };
  writeFileSync(new URL("meta.json", RAW_DIR), JSON.stringify(meta, null, 2) + "\n");
  console.log(meta);
}

await main();
