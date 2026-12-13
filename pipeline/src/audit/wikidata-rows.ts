/**
 * Wikidata join, leave and loan dates as club rows for the same-squad check.
 * Month- or day-exact dates only. A dated loan elsewhere becomes a loan away from
 * the one club the player was signed to then. Pure functions.
 */
import { DAY, MONTH } from "../spike/dates";
import type { RawStint, RawTeam } from "../wikidata/raw";
import type { ClubRow } from "./club-presence";
import type { PackPlayer } from "./club-pairs";
import type { WikiStint } from "./pairs";
import { wikidataDates } from "./wikidata-dates";

/** Wikidata item for "loan" as the way a player joined a club. */
export const LOAN = "Q2914547";

const exact = (p: number | null) => p === DAY || p === MONTH;
const year = (d: string) => Number(d.slice(0, 4));

/** "club|player" → rows from Wikidata. */
export function wikidataRows(
  players: PackPlayer[],
  raw: RawStint[],
  teams: Map<string, RawTeam>,
  nowYear: number,
): Map<string, ClubRow[]> {
  const out = new Map<string, ClubRow[]>();
  const add = (club: string, row: ClubRow) => {
    const key = `${club}|${row.player}`;
    out.set(key, [...(out.get(key) ?? []), row]);
  };
  const spells: WikiStint[] = players.flatMap((p) =>
    p.clubs.map((c) => ({
      player: p.id,
      clubQid: c.club,
      clubTitle: c.name,
      startYear: c.from,
      endYear: c.to,
      loan: c.loan,
    })),
  );
  for (const [key, t] of wikidataDates(spells, raw, teams)) {
    const [player, club] = key.split("|") as [string, string];
    const loanHere = spells.some((s) => s.player === player && s.clubQid === club && s.loan);
    for (const date of t.in) add(club, { player, dir: "in", loan: loanHere, date });
    for (const date of t.out) add(club, { player, dir: "out", loan: false, date });
  }
  const byId = new Map(players.map((p) => [p.id, p]));
  for (const r of raw) {
    if (r.acquisition !== LOAN || !r.start || !r.end) continue;
    if (!exact(r.startPrecision) || !exact(r.endPrecision)) continue;
    const p = byId.get(r.player);
    if (!p) continue;
    const y = year(r.start);
    const parents = [
      ...new Set(
        p.clubs
          .filter((c) => !c.loan && c.club !== r.team && c.from <= y && y <= (c.to ?? nowYear))
          .map((c) => c.club),
      ),
    ];
    if (parents.length !== 1) continue;
    add(parents[0]!, {
      player: p.id,
      dir: "out",
      loan: true,
      date: { date: r.start.slice(0, 10), precision: r.startPrecision! },
      until: { date: r.end.slice(0, 10), precision: r.endPrecision! },
    });
  }
  return out;
}
