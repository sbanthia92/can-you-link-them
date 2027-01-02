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

/** Wikidata's position words, as the four shown in search. */
export function wikidataPosition(pos: string | null | undefined): string | undefined {
  const p = (pos ?? "").toLowerCase();
  if (!p) return undefined;
  if (/goalkeeper/.test(p)) return "Goalkeeper";
  if (/defensive midfield/.test(p)) return "Midfielder";
  if (/defender|back|stopper|sweeper|libero/.test(p)) return "Defender";
  if (/midfield|wing half|playmaker/.test(p)) return "Midfielder";
  if (/forward|striker|winger|attacker/.test(p)) return "Forward";
  return undefined;
}

/** API-Football's details, with Wikidata's position when the API has none. */
export function withFallback(d: Details, wikidata: string | null | undefined): Details {
  if (d.position) return d;
  const position = wikidataPosition(wikidata);
  return position ? { ...d, position } : d;
}

/**
 * Name, nationality and position for players the API has in none of our club seasons
 * (raw/missing-players.json). Players the API does have stay as they are.
 */
export function fillDetails<P extends { id: string; name: string } & Details>(
  players: P[],
  missing: { id: string; name: string; nationality?: string; position?: string }[],
  apiId: Map<string, number>,
): P[] {
  const byId = new Map(missing.map((m) => [m.id, m]));
  return players.map((p) => {
    const m = byId.get(p.id);
    if (!m || apiId.has(p.id)) return p;
    return {
      ...p,
      name: m.name,
      ...(m.nationality && { nationality: m.nationality }),
      ...(m.position && { position: m.position }),
    };
  });
}

/** A player's name to show and, if the API has it wrong, their nationality (raw/right-details.json). */
export interface RightDetails {
  id: string;
  name: string;
  nationality?: string;
}

/**
 * Put the hand-checked details over the ones from the sources. Run it last, so
 * nothing else in the refresh can undo them. Every other player stays as is.
 */
export function correctDetails<P extends { id: string; name: string } & Details>(
  players: P[],
  right: RightDetails[],
): P[] {
  const byId = new Map(right.map((r) => [r.id, r]));
  return players.map((p) => ({ ...p, ...byId.get(p.id) }));
}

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
