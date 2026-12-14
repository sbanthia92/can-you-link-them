/**
 * Nationality and position for search results, from API-Football's season
 * lists: the latest nationality seen, and the position with the most
 * appearances over all seasons. Positions are shown as Goalkeeper, Defender,
 * Midfielder or Forward.
 */
import type { SeasonStat } from "./season";

export interface Details {
  nationality?: string;
  position?: string;
}

interface Acc {
  nationality: string | null;
  season: number;
  positions: Map<string, number>;
}

const POSITION: Record<string, string> = {
  Goalkeeper: "Goalkeeper",
  Defender: "Defender",
  Midfielder: "Midfielder",
  Attacker: "Forward",
};

export class DetailsCollector {
  private acc = new Map<number, Acc>();

  /** Add one player's row from a club season list. */
  add(apiId: number, season: number, nationality: string | null, stats: SeasonStat[] = []) {
    let a = this.acc.get(apiId);
    if (!a) {
      a = { nationality: null, season: -1, positions: new Map() };
      this.acc.set(apiId, a);
    }
    if (nationality && season >= a.season) {
      a.nationality = nationality;
      a.season = season;
    }
    for (const st of stats) {
      const pos = POSITION[st.games?.position ?? ""];
      if (pos) a.positions.set(pos, (a.positions.get(pos) ?? 0) + (st.games?.appearences ?? 0));
    }
  }

  /** The player's nationality and main position, where known. */
  get(apiId: number | undefined): Details {
    const a = apiId === undefined ? undefined : this.acc.get(apiId);
    if (!a) return {};
    const out: Details = {};
    if (a.nationality) out.nationality = a.nationality;
    let best = -1;
    for (const [pos, n] of a.positions)
      if (n > best) {
        best = n;
        out.position = pos;
      }
    return out;
  }
}
