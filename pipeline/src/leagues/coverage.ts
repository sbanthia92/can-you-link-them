/** Is API-Football's data for a club season complete enough to use? Pure functions, no network. */
import type { SeasonStat } from "../apifootball/season";
import { appearances } from "../apifootball/season";

export interface League {
  id: number;
  name: string;
  country: string;
  /** Clubs in the league that season (start year). */
  clubs: (season: number) => number;
}

export const NEW_LEAGUES: League[] = [
  {
    id: 94,
    name: "Primeira Liga",
    country: "Portugal",
    clubs: (season) => (season < 2014 ? 16 : 18),
  },
  { id: 88, name: "Eredivisie", country: "Netherlands", clubs: () => 18 },
  {
    id: 203,
    name: "Süper Lig",
    country: "Turkey",
    clubs: (season) => ({ 2020: 21, 2021: 20, 2022: 19, 2023: 20, 2024: 19 })[season] ?? 18,
  },
];
/** Next in line after those three. */
export const LATER_LEAGUES: League[] = [
  {
    id: 144,
    name: "Jupiler Pro League",
    country: "Belgium",
    clubs: (season) => (season >= 2020 && season <= 2022 ? 18 : 16),
  },
  { id: 179, name: "Premiership", country: "Scotland", clubs: () => 12 },
];
/** Already in the game: shows what "normal" looks like in the same source. */
export const BASELINE: League = { id: 135, name: "Serie A", country: "Italy", clubs: () => 20 };

/** A club uses far more than 18 players in a season, so a shorter list has holes. */
export const MIN_PLAYERS = 18;

export type StatRow = SeasonStat & { games?: { lineups?: number | null } | null };
export interface PlayerRow {
  statistics?: StatRow[];
}

export type Status = "ok" | "short list" | "no appearances" | "no list";
export interface ClubSeason {
  club: string;
  season: number;
  /** Players on the list. */
  listed: number;
  /** Players with 1+ appearance under the game's own rule. */
  played: number;
  /** League games the starts add up to (11 per game). */
  games: number;
  status: Status;
}

export function checkClubSeason(
  club: string,
  teamId: number,
  leagueId: number,
  season: number,
  rows: PlayerRow[],
): ClubSeason {
  const played = rows.filter((r) => appearances(r.statistics, teamId, season) > 0).length;
  let starts = 0;
  for (const st of rows.flatMap((r) => r.statistics ?? []))
    if (
      st.team?.id === teamId &&
      st.league?.id === leagueId &&
      (st.league.season ?? season) === season
    )
      starts += st.games?.lineups ?? 0;
  const status: Status = !rows.length
    ? "no list"
    : !played
      ? "no appearances"
      : played < MIN_PLAYERS
        ? "short list"
        : "ok";
  return { club, season, listed: rows.length, played, games: Math.round(starts / 11), status };
}

export const seasonLabel = (s: number) => `${s}-${String(s + 1).slice(2)}`;

export function middle(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return !v.length ? 0 : v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** The plain answer for one league: do we have every season asked for? */
export function leagueAnswer(league: League, seasons: number[], checked: ClubSeason[]): string {
  const gaps = seasons.filter((s) => {
    const c = checked.filter((x) => x.season === s);
    return c.length < league.clubs(s) || c.some((x) => x.status !== "ok");
  });
  const first = seasonLabel(seasons[0]!);
  if (!gaps.length) return `- **${league.country}: yes**, every club from ${first} on.`;
  if (gaps.length === seasons.length) return `- **${league.country}: no**, every season has gaps.`;
  const from = seasons.find((s) => gaps.every((g) => g < s));
  return (
    `- **${league.country}: not all.** Seasons with gaps: ${gaps.map(seasonLabel).join(", ")}.` +
    (from === undefined ? "" : ` Every club is there from ${seasonLabel(from)} on.`)
  );
}

/** One league's part of the report: a row per season, then every club season that isn't ok. */
export function leagueReport(league: League, seasons: number[], checked: ClubSeason[]): string {
  const rows = seasons.map((s) => {
    const c = checked.filter((x) => x.season === s);
    const ok = c.filter((x) => x.status === "ok").length;
    const cells = [
      seasonLabel(s),
      `${c.length} of ${league.clubs(s)}`,
      ok,
      middle(c.map((x) => x.played)),
      `${middle(c.map((x) => x.games))} of ${(league.clubs(s) - 1) * 2}`,
    ];
    return `| ${cells.join(" | ")} |`;
  });
  const bad = checked.filter((x) => x.status !== "ok");
  return [
    `## ${league.name} (${league.country})`,
    "",
    "| Season | Clubs found | Usable | Players used (middle club) | League games covered (middle club) |",
    "|---|---|---|---|---|",
    ...rows,
    "",
    `Not usable: ${bad.length} of ${checked.length} club seasons found.`,
    "",
    ...bad.map(
      (x) =>
        `- ${x.club} ${seasonLabel(x.season)}: ${x.status} (${x.listed} listed, ${x.played} played)`,
    ),
    "",
  ].join("\n");
}
