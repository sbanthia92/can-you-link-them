/**
 * Settle unsure pairs with API-Football line-ups (same match-day squad rule).
 * Runs in GitHub Actions (.github/workflows/data-apifootball.yml).
 *
 * Steps, each resumable from the on-disk cache:
 *   1. map       find each player of an unsure pair in API-Football (birth date must match)
 *   2. teams     list each mapped player's teams and seasons; flag national teams
 *   3. coverage  per team: which league seasons say they have line-ups (report only)
 *   4. pull      fixtures of every shared team season, then line-ups 20 games per call
 *   5. settle    linked / not linked / unsure per pair
 * AF_STEP=coverage stops after step 3. AF_MAX_CALLS caps calls per run.
 *
 * Writes only derived results (never raw API data):
 *   pipeline/raw/matchday-verdicts.json.gz and pipeline/review/apifootball-report.md
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadGz, saveGz } from "../wikidata/raw";
import { ApiFootball, BudgetSpent, errorText } from "./client";
import type {
  AfPlayerTeam,
  AfProfile,
  AfSquad,
  AfTransfer,
  MatchdayVerdict,
  PackClub,
  TeamMove,
} from "./match";
import {
  appearanceSpans,
  clubTeamVotes,
  isCompetitive,
  isFinished,
  normName,
  pairWindow,
  pickTeamByName,
  pickProfile,
  rosterSeasons,
  searchTerms,
  settlePair,
  sharedTeamSeasons,
  teamMoves,
} from "./match";

interface PackPlayer {
  id: string;
  name: string;
  birth: string;
  clubs: PackClub[];
}
interface Pack {
  players: PackPlayer[];
  unsure: [number, number][];
}

const CACHE = process.env.AF_CACHE ?? ".cache/apifootball";
const STEP = process.env.AF_STEP ?? "all";
const NOW = new Date().getUTCFullYear();

interface ProfileRow {
  player: {
    id: number;
    name: string;
    firstname: string | null;
    lastname: string | null;
    birth: { date: string | null };
  };
}
interface PlayerTeamRow {
  team: { id: number; name: string };
  seasons: number[];
}
interface TeamRow {
  team: { id: number; name: string; national: boolean };
}
interface LeagueRow {
  league: { id: number; name: string; type: string };
  seasons: { year: number; coverage?: { fixtures?: { lineups?: boolean } } }[];
}
interface FixtureRow {
  fixture: { id: number; date?: string; status: { short: string } };
  league: { name: string; season: number };
  teams: { home: { id: number }; away: { id: number } };
}
interface LineupRow {
  fixture: { id: number };
  lineups?: {
    team: { id: number };
    startXI: { player: { id: number } }[];
    substitutes: { player: { id: number } }[];
  }[];
}

interface TransferRow {
  transfers?: {
    date: string;
    type: string | null;
    teams: { in: { id: number | null }; out: { id: number | null } };
  }[];
}

interface StatusRow {
  subscription?: { plan?: string; active?: boolean };
  requests?: { current?: number; limit_day?: number };
}

/** AF_STEP=status: check the key and plan, and that one known player is found. Few calls. */
async function status(api: ApiFootball) {
  const raw = (await fetchStatus()) as { errors: unknown; response: StatusRow | StatusRow[] };
  const s = Array.isArray(raw.response) ? raw.response[0] : raw.response;
  const errs = errorText(raw.errors);
  const rows = await api.getAll<ProfileRow>("/players/profiles", { search: "Messi" });
  const messi = pickProfile(
    rows.map((r) => ({
      id: r.player.id,
      name: r.player.name,
      firstname: r.player.firstname,
      lastname: r.player.lastname,
      birth: r.player.birth.date,
    })),
    { name: "Lionel Messi", birth: "1987-06-24" },
  );
  const lines = [
    "# API-Football connection test",
    "",
    `Run ${new Date().toISOString().slice(0, 16)}Z. No API data is stored here, only this summary.`,
    "",
    `- Key accepted: ${errs ? "no (" + errs + ")" : "yes"}`,
    `- Plan: ${s?.subscription?.plan ?? "unknown"}, active: ${s?.subscription?.active ?? "unknown"}`,
    `- Calls used today: ${s?.requests?.current ?? "?"} of ${s?.requests?.limit_day ?? "?"}`,
    `- Test search "Messi": ${rows.length} profiles, Lionel Messi found by birth date: ${messi ? "yes" : "no"}`,
  ];
  writeReport(lines);
  console.log(lines.join("\n"));
}

async function fetchStatus(): Promise<unknown> {
  const base = process.env.AF_BASE ?? "https://v3.football.api-sports.io";
  const res = await fetch(`${base}/status`, {
    headers: { "x-apisports-key": process.env.API_FOOTBALL_KEY ?? "" },
  });
  return res.json();
}

/** AF_STEP=probe, AF_PROBE="Name A|Name B": show why name search misses players (log only). */
async function probe(api: ApiFootball) {
  const pack = loadGz<Pack>("links.json.gz");
  for (const name of (process.env.AF_PROBE ?? "").split("|").filter(Boolean)) {
    const p = pack.players.find((x) => x.name === name);
    if (!p) {
      console.log(`probe ${name}: not in our data`);
      continue;
    }
    console.log(
      `probe ${name}: born ${p.birth.slice(0, 10)}, terms ${JSON.stringify(searchTerms(name))}`,
    );
    for (const term of searchTerms(name)) {
      try {
        const rows = await api.getAll<ProfileRow>("/players/profiles", { search: term });
        const year = p.birth.slice(0, 4);
        const near = rows.filter((r) => r.player.birth.date?.startsWith(year)).slice(0, 6);
        console.log(
          `probe   "${term}": ${rows.length} results; born ${year}: ${near.map((r) => `${r.player.name} (${r.player.firstname} / ${r.player.lastname}) ${r.player.birth.date}`).join("; ")}`,
        );
      } catch (e) {
        console.log(`probe   "${term}": error ${(e as Error).message.slice(0, 120)}`);
      }
    }
  }
}

async function main() {
  const api = ApiFootball.fromEnv(CACHE);
  if (STEP === "status") return status(api);
  if (process.env.AF_PROBE) await probe(api);
  if (STEP === "probe") return;
  const pack = loadGz<Pack>("links.json.gz");
  const P = pack.players;
  const pairs = pack.unsure
    .map(([a, b]) => ({ a, b, win: pairWindow(P[a]!.clubs, P[b]!.clubs, NOW) }))
    .filter(
      (p): p is { a: number; b: number; win: { from: number; to: number } } => p.win !== null,
    );
  const involved = [...new Set(pairs.flatMap((p) => [p.a, p.b]))];
  console.log(`${pairs.length} unsure pairs, ${involved.length} players`);

  const log = () => console.log(`  calls ${api.calls}, cached ${api.cached}`);
  try {
    // 1. map players
    const afId = new Map<number, number>();
    const missWhy = new Map<number, string>();
    for (const [i, idx] of involved.entries()) {
      const p = P[idx]!;
      const found: AfProfile[] = [];
      const terms = searchTerms(p.name);
      if (terms.length === 0) missWhy.set(idx, "name too short to search (API needs 4+ letters)");
      for (const term of terms) {
        let rows: ProfileRow[] = [];
        try {
          rows = await api.getAll<ProfileRow>("/players/profiles", { search: term });
        } catch (e) {
          if (e instanceof BudgetSpent) throw e;
          console.warn(`search "${term}" failed: ${(e as Error).message}`);
          continue;
        }
        found.push(
          ...rows.map((r) => ({
            id: r.player.id,
            name: r.player.name,
            firstname: r.player.firstname,
            lastname: r.player.lastname,
            birth: r.player.birth.date,
          })),
        );
        const pick = pickProfile(found, p);
        if (pick) {
          afId.set(idx, pick.id);
          break;
        }
      }
      if (!afId.has(idx) && !missWhy.has(idx)) {
        const born = p.birth.slice(0, 10);
        const sameDay = found.filter((f) => f.birth?.slice(0, 10) === born).length;
        const sameYear = found.filter((f) => f.birth?.startsWith(born.slice(0, 4))).length;
        missWhy.set(
          idx,
          found.length === 0
            ? `no search results for ${terms.map((t) => `"${t}"`).join(", ")}`
            : sameDay > 1
              ? `${sameDay} people share the birth date; name did not decide`
              : sameYear > 0
                ? `${found.length} results, ${sameYear} born the same year but none on ${born}`
                : `${found.length} results, none born in ${born.slice(0, 4)}`,
        );
      }
      if (i % 500 === 0) {
        console.log(`map ${i}/${involved.length}: ${afId.size} found`);
        log();
      }
    }
    console.log(`mapped ${afId.size} of ${involved.length} players by name search`);

    // 2. teams per player, and which teams are national
    const teamsOf = new Map<number, AfPlayerTeam[]>();
    const loadTeams = async () => {
      for (const [idx, id] of afId) {
        if (teamsOf.has(idx)) continue;
        const rows = (await api.get<PlayerTeamRow>("/players/teams", { player: id })).response;
        teamsOf.set(
          idx,
          rows.map((r) => ({ teamId: r.team.id, seasons: r.seasons })),
        );
      }
    };
    await loadTeams();

    // 1b. players the name search missed: look in their clubs' squad lists, match by birth date
    const clubTeam = clubTeamVotes(
      [...teamsOf.entries()].map(([idx, teams]) => ({ clubs: P[idx]!.clubs, teams })),
      NOW,
    );
    console.log(`${clubTeam.size} of our clubs mapped to API-Football teams by votes`);
    // clubs with too few found players to vote: look them up by name
    let byName = 0;
    const wanted = new Map<string, string>();
    for (const idx of involved) {
      if (afId.has(idx)) continue;
      for (const c of P[idx]!.clubs)
        if ((c.to ?? NOW) >= 2008 && !clubTeam.has(c.club) && c.name) wanted.set(c.club, c.name);
    }
    for (const [club, name] of wanted) {
      const term = normName(name);
      if (term.length < 3) continue;
      try {
        const rows = (await api.get<TeamRow>("/teams", { search: term })).response;
        const id = pickTeamByName(
          rows.map((r) => ({ id: r.team.id, name: r.team.name, national: r.team.national })),
          name,
        );
        if (id !== null) {
          clubTeam.set(club, id);
          byName++;
        }
      } catch (e) {
        if (e instanceof BudgetSpent) throw e;
      }
    }
    console.log(`${byName} more clubs mapped by name`);
    let rosterHits = 0;
    for (const idx of involved) {
      if (afId.has(idx)) continue;
      const p = P[idx]!;
      const tries = rosterSeasons(p.clubs, clubTeam, NOW);
      const last = Math.max(...p.clubs.map((c) => c.to ?? NOW));
      missWhy.set(
        idx,
        `${missWhy.get(idx)}; ` +
          (last < 2008
            ? "career ended before 2008 (no squad lists to check)"
            : tries.length === 0
              ? "none of his clubs could be matched to an API-Football team"
              : `not in ${tries.length} squad list(s) checked`),
      );
      const probing = (process.env.AF_PROBE ?? "").split("|").includes(p.name);
      if (probing) console.log(`probe ${p.name}: squad lists to check ${JSON.stringify(tries)}`);
      for (const ts of tries) {
        let rows: ProfileRow[] = [];
        try {
          rows = await api.getAll<ProfileRow>("/players", { team: ts.teamId, season: ts.season });
        } catch (e) {
          if (e instanceof BudgetSpent) throw e;
          console.warn(`squad ${ts.teamId}/${ts.season} failed: ${(e as Error).message}`);
          continue;
        }
        const pick = pickProfile(
          rows.map((r) => ({
            id: r.player.id,
            name: r.player.name,
            firstname: r.player.firstname,
            lastname: r.player.lastname,
            birth: r.player.birth.date,
          })),
          p,
        );
        if (probing)
          console.log(
            `probe   ${ts.teamId}/${ts.season}: ${rows.length} players, same birth date: ${rows.filter((r) => r.player.birth.date === p.birth.slice(0, 10)).length}, picked ${pick?.id ?? "none"}`,
          );
        if (pick) {
          afId.set(idx, pick.id);
          missWhy.delete(idx);
          rosterHits++;
          break;
        }
      }
    }
    console.log(
      `found ${rosterHits} more in squad lists; ${afId.size} of ${involved.length} mapped`,
    );
    const csv = (x: string) => (/[",]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    mkdirSync("review", { recursive: true });
    writeFileSync(
      "review/apifootball-unmatched.csv",
      [
        "rank,player,born,career_end,why_not_found",
        ...[...missWhy.entries()]
          .sort(([a], [b]) => a - b)
          .map(([idx, why]) => {
            const p = P[idx]!;
            const end = Math.max(...p.clubs.map((c) => c.to ?? NOW));
            return [String(idx + 1), p.name, p.birth.slice(0, 10), String(end), why]
              .map(csv)
              .join(",");
          }),
      ].join("\n") + "\n",
    );
    await loadTeams();
    const national = new Map<number, boolean>();
    const neededTeams = new Set<number>();
    const shared = new Map<string, { teamId: number; season: number }[]>();
    // national flags are needed before shared seasons, so fetch for teams both players list
    for (const { a, b } of pairs) {
      const ta = teamsOf.get(a);
      const tb = teamsOf.get(b);
      if (!ta || !tb) continue;
      for (const t of ta) if (tb.some((u) => u.teamId === t.teamId)) neededTeams.add(t.teamId);
    }
    for (const t of neededTeams) {
      const row = (await api.get<TeamRow>("/teams", { id: t })).response[0];
      national.set(t, row?.team.national ?? false);
    }
    const teamSeasons = new Map<string, { teamId: number; season: number }>();
    for (const { a, b, win } of pairs) {
      const ta = teamsOf.get(a);
      const tb = teamsOf.get(b);
      if (!ta || !tb) continue;
      const s = sharedTeamSeasons(ta, tb, win.from, win.to, (t) => national.get(t) ?? false);
      shared.set(`${a}|${b}`, s);
      for (const x of s) teamSeasons.set(`${x.teamId}|${x.season}`, x);
    }
    console.log(`${teamSeasons.size} shared team seasons to pull`);
    log();

    // 3. coverage report from league flags
    const coverage = { yes: 0, no: 0, unknown: 0 };
    const coveredTeams = new Set([...teamSeasons.values()].map((x) => x.teamId));
    const flags = new Map<string, boolean>();
    for (const t of coveredTeams) {
      const rows = (await api.get<LeagueRow>("/leagues", { team: t })).response;
      for (const r of rows)
        for (const s of r.seasons)
          if (s.coverage?.fixtures?.lineups) flags.set(`${t}|${s.year}`, true);
          else if (!flags.has(`${t}|${s.year}`)) flags.set(`${t}|${s.year}`, false);
    }
    for (const k of teamSeasons.keys()) {
      const f = flags.get(k);
      if (f === true) coverage.yes++;
      else if (f === false) coverage.no++;
      else coverage.unknown++;
    }
    const byDecade = new Map<number, { yes: number; all: number }>();
    for (const [k, x] of teamSeasons) {
      const d = Math.floor(x.season / 5) * 5;
      const e = byDecade.get(d) ?? { yes: 0, all: 0 };
      e.all++;
      if (flags.get(k)) e.yes++;
      byDecade.set(d, e);
    }
    const covLines = [...byDecade.entries()]
      .sort(([a], [b]) => a - b)
      .map(
        ([d, e]) =>
          `| ${d}–${d + 4} | ${e.all} | ${e.yes} | ${Math.round((100 * e.yes) / e.all)}% |`,
      );
    const head = [
      "# API-Football line-up check",
      "",
      `Built ${new Date().toISOString().slice(0, 10)}. Derived counts only; no API-Football data is stored in this repo.`,
      "",
      `- Unsure pairs: ${pairs.length}; players involved: ${involved.length}; found in API-Football: ${afId.size} (${rosterHits} via club squad lists)`,
      `- Shared team seasons: ${teamSeasons.size} (line-ups flagged: ${coverage.yes}, not flagged: ${coverage.no}, unknown: ${coverage.unknown})`,
      "",
      "| Seasons | Team seasons | Line-ups flagged | Share |",
      "|---|---:|---:|---:|",
      ...covLines,
    ];
    writeReport(head);
    log();
    if (STEP === "coverage") return;

    // 4. fixtures, then line-ups 20 games per call
    const squads: AfSquad[] = [];
    const wantIds: number[] = [];
    const fixtureMeta = new Map<number, { season: number; teams: number[]; date?: string }>();
    for (const x of teamSeasons.values()) {
      const rows = (await api.get<FixtureRow>("/fixtures", { team: x.teamId, season: x.season }))
        .response;
      for (const r of rows) {
        if (!isFinished(r.fixture.status.short) || !isCompetitive(r.league.name)) continue;
        const m = fixtureMeta.get(r.fixture.id) ?? {
          season: r.league.season,
          teams: [],
          date: r.fixture.date?.slice(0, 10),
        };
        if (!m.teams.includes(x.teamId)) m.teams.push(x.teamId);
        if (!fixtureMeta.has(r.fixture.id)) wantIds.push(r.fixture.id);
        fixtureMeta.set(r.fixture.id, m);
      }
    }
    wantIds.sort((a, b) => a - b);
    console.log(`${wantIds.length} fixtures; ${Math.ceil(wantIds.length / 20)} line-up calls`);
    log();
    for (let i = 0; i < wantIds.length; i += 20) {
      const batch = wantIds.slice(i, i + 20);
      let rows: LineupRow[] = [];
      try {
        rows = (await api.get<LineupRow>("/fixtures", { ids: batch.join("-") })).response;
      } catch (e) {
        if (e instanceof BudgetSpent) throw e;
        // the API sometimes fails a batch; fetch one by one and skip any that still fail
        console.warn(`batch failed (${(e as Error).message.slice(0, 80)}); retrying one by one`);
        for (const id of batch) {
          try {
            rows.push(...(await api.get<LineupRow>("/fixtures", { id })).response);
          } catch (e2) {
            if (e2 instanceof BudgetSpent) throw e2;
            console.warn(`fixture ${id} skipped`);
          }
        }
      }
      for (const r of rows) {
        const m = fixtureMeta.get(r.fixture.id);
        if (!m) continue;
        for (const team of m.teams) {
          const l = r.lineups?.find((x) => x.team?.id === team);
          const xi = l?.startXI ?? [];
          const bench = l?.substitutes ?? [];
          const ids = [...xi, ...bench]
            .map((p) => p?.player?.id)
            .filter((id): id is number => typeof id === "number");
          squads.push({
            fixtureId: r.fixture.id,
            teamId: team,
            season: m.season,
            squad: ids.length ? ids : null,
          });
        }
      }
      if ((i / 20) % 500 === 0) {
        console.log(`line-ups ${i}/${wantIds.length}`);
        log();
      }
    }

    // games the API never returned count as having no line-up, so they block "not linked"
    const got = new Set(squads.map((x) => x.fixtureId));
    for (const id of wantIds) {
      if (got.has(id)) continue;
      const m = fixtureMeta.get(id)!;
      for (const team of m.teams)
        squads.push({ fixtureId: id, teamId: team, season: m.season, squad: null });
    }

    // 5. settle
    const byTeamSeason = new Map<string, AfSquad[]>();
    for (const s of squads) {
      const k = `${s.teamId}|${s.season}`;
      const arr = byTeamSeason.get(k) ?? [];
      arr.push(s);
      byTeamSeason.set(k, arr);
    }
    // AF_DEBUG="Name A|Name B": print why one pair got its verdict (counts only).
    const dbg = process.env.AF_DEBUG?.split("|");
    if (dbg?.length === 2) {
      const ia = P.findIndex((p) => p.name === dbg[0]);
      const ib = P.findIndex((p) => p.name === dbg[1]);
      const xa = afId.get(ia);
      const xb = afId.get(ib);
      console.log(`debug ${dbg[0]} -> ${xa}, ${dbg[1]} -> ${xb}`);
      console.log(`debug teams A ${JSON.stringify(teamsOf.get(ia))}`);
      console.log(`debug teams B ${JSON.stringify(teamsOf.get(ib))}`);
      const s =
        shared.get(`${Math.min(ia, ib)}|${Math.max(ia, ib)}`) ??
        shared.get(`${ia}|${ib}`) ??
        shared.get(`${ib}|${ia}`);
      console.log(`debug shared ${JSON.stringify(s)}`);
      for (const x of s ?? []) {
        const g = byTeamSeason.get(`${x.teamId}|${x.season}`) ?? [];
        const withA = g.filter((y) => xa !== undefined && y.squad?.includes(xa)).length;
        const withB = g.filter((y) => xb !== undefined && y.squad?.includes(xb)).length;
        const noBench = g.filter((y) => y.benchMissing).length;
        const sample = g.find((y) => y.squad)?.squad?.length;
        console.log(
          `debug ${x.teamId}/${x.season}: games ${g.length}, with A ${withA}, with B ${withB}, no bench ${noBench}, squad size ${sample}`,
        );
      }
    }
    const verdicts: [string, string, MatchdayVerdict["kind"], string][] = [];
    const counts = new Map<string, number>();
    for (const { a, b } of pairs) {
      const ia = afId.get(a);
      const ib = afId.get(b);
      let v: MatchdayVerdict;
      if (ia === undefined || ib === undefined)
        v = { kind: "unsure", why: "player not found in API-Football" };
      else {
        const s = shared.get(`${a}|${b}`) ?? [];
        const games = s.flatMap((x) => byTeamSeason.get(`${x.teamId}|${x.season}`) ?? []);
        v = settlePair(ia, ib, s, games);
      }
      const why = v.kind === "unsure" ? v.why.replace(/^\d+ of \d+ /, "some ") : "";
      verdicts.push([P[a]!.id, P[b]!.id, v.kind, why]);
      const key = v.kind === "unsure" ? `unsure: ${why}` : v.kind;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    saveGz("matchday-verdicts.json.gz", {
      meta: {
        rule: "Same men's senior club match-day squad (starting XI or bench) in one competitive game.",
        built: new Date().toISOString().slice(0, 10),
        source: "Derived from API-Football line-ups; yes/no facts only.",
      },
      verdicts,
    });
    writeReport([
      ...head,
      "",
      "## Results",
      "",
      "| Verdict | Pairs |",
      "|---|---:|",
      ...[...counts.entries()].sort((x, y) => y[1] - x[1]).map(([k, n]) => `| ${k} | ${n} |`),
    ]);
    log();

    // 6. dated facts for the club check (Dec 13 rule: same squad at the same time).
    // Kept in the Actions cache only, never committed (raw API data stays private).
    const teamClub = new Map<number, string | null>();
    for (const [club, team] of clubTeam) teamClub.set(team, teamClub.has(team) ? null : club);
    const playerIdx = new Map<number, number>();
    for (const [idx, id] of afId) playerIdx.set(id, idx);
    const daysAt = new Map<string, string[]>(); // "qid|club" → match-day squad days
    for (const sq of squads) {
      const club = teamClub.get(sq.teamId);
      const date = fixtureMeta.get(sq.fixtureId)?.date;
      if (!club || !date || !sq.squad) continue;
      for (const id of sq.squad) {
        const idx = playerIdx.get(id);
        if (idx === undefined) continue;
        const key = `${P[idx]!.id}|${club}`;
        daysAt.set(key, [...(daysAt.get(key) ?? []), date]);
      }
    }
    const spans: [string, string, string, string][] = [];
    for (const [key, days] of daysAt) {
      const [qid, club] = key.split("|") as [string, string];
      for (const [from, to] of appearanceSpans(days)) spans.push([qid, club, from, to]);
    }
    const moves: (TeamMove & { player: string; club: string })[] = [];
    for (const [idx, id] of afId) {
      let rows: TransferRow[] = [];
      try {
        rows = (await api.get<TransferRow>("/transfers", { player: id })).response;
      } catch (e) {
        if (e instanceof BudgetSpent) throw e;
        continue;
      }
      const list: AfTransfer[] = (rows[0]?.transfers ?? []).map((t) => ({
        date: t.date,
        type: t.type,
        inTeam: t.teams.in.id ?? -1,
        outTeam: t.teams.out.id ?? -1,
      }));
      for (const c of new Set(P[idx]!.clubs.map((x) => x.club))) {
        const team = clubTeam.get(c);
        if (team === undefined || teamClub.get(team) !== c) continue;
        for (const m of teamMoves(list, team)) moves.push({ ...m, player: P[idx]!.id, club: c });
      }
    }
    writeFileSync(`${CACHE}/../af-dated.json.gz`, gzipSync(JSON.stringify({ spans, moves })));
    console.log(`dated facts: ${spans.length} squad spans, ${moves.length} transfer moves`);
    log();
  } catch (e) {
    if (e instanceof BudgetSpent) {
      console.log(e.message);
      log();
      return;
    }
    throw e;
  }
}

function writeReport(lines: string[]) {
  mkdirSync("review", { recursive: true });
  writeFileSync("review/apifootball-report.md", lines.join("\n") + "\n");
}

await main();
