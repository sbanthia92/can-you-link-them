/** Temporary: print the cached statistics rows of a few players (no API calls). */
import { ApiFootball } from "./client";

const api = new ApiFootball("none", ".cache/apifootball", 0);
const want = /rooney|lampard|kompany|gerrard|modri|kerkez/i;
const lists: [number, number][] = [
  [33, 2010], [33, 2016], [49, 2012], [50, 2015], [40, 2013], [541, 2025], [40, 2025], [40, 2024], [45, 2017],
];
type Row = { player: { id: number; name: string }; statistics?: unknown[] };
for (const [team, season] of lists) {
  try {
    const rows = await api.getAll<Row>("/players", { team, season });
    console.log(`== team ${team} season ${season}: ${rows.length} rows`);
    for (const r of rows.filter((r) => want.test(r.player.name)))
      console.log(r.player.name, JSON.stringify((r.statistics ?? []).map((s) => {
        const x = s as { team?: { id?: number }; league?: { id?: number; season?: number; name?: string }; games?: { appearences?: number } };
        return [x.team?.id, x.league?.id, x.league?.name, x.league?.season, x.games?.appearences];
      })));
  } catch (e) {
    console.log(`== team ${team} season ${season}: ${(e as Error).message}`);
  }
}
