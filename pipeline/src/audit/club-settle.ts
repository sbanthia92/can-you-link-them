/**
 * Redo pairs under the Dec 13, 2026 teammate rule: both in the club's senior squad
 * at the same time. Every pair API-Football did not prove linked is checked with
 * club season pages, plus (when the match-day job left them in its cache)
 * API-Football transfer dates and match-day squad days: linked if surely at a
 * shared club together, not linked if
 * never possibly together at any shared club, else unsure. Writes
 * raw/club-verdicts.json.gz (yes/no facts) and review/club-seasons-report.md.
 * Run: pnpm --filter @cylt/pipeline club-seasons (after club-seasons:fetch).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { DAY, dateRange } from "../spike/dates";
import { loadGz, saveGz } from "../wikidata/raw";
import type { ClubRow, Days, LoanAway, Together } from "./club-presence";
import { presence, surePresence, together } from "./club-presence";
import type { PackPlayer } from "./club-pairs";
import { sharedClubs, stintsAt } from "./club-pairs";
import type { ClubSeasons } from "./fetch/club-seasons";
import type { RawStint, RawTeam } from "../wikidata/raw";
import { wikidataRows } from "./wikidata-rows";

const pack = loadGz<{ players: PackPlayer[] }>("links.json.gz");
const byId = new Map(pack.players.map((p) => [p.id, p]));
const verdicts = loadGz<{ verdicts: [string, string, string, string][] }>(
  "matchday-verdicts.json.gz",
).verdicts;
const clubs = loadGz<ClubSeasons[]>("club-seasons.json.gz");
const now = new Date();
const nowYear = now.getUTCFullYear();
const today = dateRange(now.toISOString().slice(0, 10), DAY)![0];

const rowsAt = new Map<string, ClubRow[]>(); // "club|player" → rows
const fetched = new Set<string>();
for (const c of clubs) {
  if (c.seasons.some((s) => s.found)) fetched.add(c.club);
  for (const s of c.seasons) {
    for (const r of s.rows) {
      const key = `${c.club}|${r.player}`;
      rowsAt.set(key, [...(rowsAt.get(key) ?? []), r]);
    }
  }
}
// Wikidata exact join, leave and loan dates.
let wdRows = 0;
const useWikidata = process.env.CLUB_WIKIDATA !== "0"; // "0" to compare without it
for (const [key, rows] of !useWikidata
  ? []
  : wikidataRows(
      pack.players,
      loadGz<RawStint[]>("stints.json.gz"),
      new Map(loadGz<RawTeam[]>("teams.json.gz").map((t) => [t.id, t])),
      nowYear,
    )) {
  rowsAt.set(key, [...(rowsAt.get(key) ?? []), ...rows]);
  wdRows += rows.length;
}
console.log(`Wikidata rows: ${wdRows}`);

// AI date pass: dates read from player articles, each checked against a quote on the page.
let aiRows = 0;
const aiPlayed: [string, string, string][] = [];
if (existsSync("raw/ai-dates.json.gz")) {
  const ai = loadGz<{ rows: [string, ClubRow][]; played: [string, string, string][] }>(
    "ai-dates.json.gz",
  );
  for (const [club, row] of ai.rows) {
    const key = `${club}|${row.player}`;
    rowsAt.set(key, [...(rowsAt.get(key) ?? []), row]);
  }
  aiRows = ai.rows.length;
  aiPlayed.push(...ai.played);
  console.log(`AI date rows: ${aiRows}, debut days: ${ai.played.length}`);
}

// API-Football facts from the match-day job's cache (not committed: raw data stays private).
const AF = ".cache/af-dated.json.gz";
const spansAt = new Map<string, Days[]>(); // "club|player" → days surely at the club
let afMoves = 0;
if (existsSync(AF)) {
  const af = JSON.parse(gunzipSync(readFileSync(AF)).toString()) as {
    spans: [string, string, string, string][];
    moves: {
      player: string;
      club: string;
      dir: "in" | "out";
      loan: boolean;
      date: string;
      until?: string;
    }[];
  };
  const day = (iso: string) => dateRange(iso, DAY)![0];
  for (const [player, club, from, to] of af.spans) {
    const key = `${club}|${player}`;
    spansAt.set(key, [...(spansAt.get(key) ?? []), [day(from), day(to)]]);
  }
  for (const m of af.moves) {
    const key = `${m.club}|${m.player}`;
    const row: ClubRow = {
      player: m.player,
      dir: m.dir,
      loan: m.loan,
      date: { date: m.date, precision: DAY },
      ...(m.until ? { until: { date: m.until, precision: DAY } } : {}),
    };
    rowsAt.set(key, [...(rowsAt.get(key) ?? []), row]);
  }
  afMoves = af.moves.length;
  console.log(`API-Football facts: ${af.spans.length} squad spans, ${af.moves.length} moves`);
}
{
  const day = (iso: string) => dateRange(iso, DAY)![0];
  for (const [player, club, date] of aiPlayed) {
    const key = `${club}|${player}`;
    spansAt.set(key, [...(spansAt.get(key) ?? []), [day(date), day(date)]]);
  }
}

const loansOf = (p: PackPlayer): LoanAway[] =>
  p.clubs.filter((c) => c.loan).map((c) => ({ from: c.from, to: c.to }));

const cache = new Map<string, { sure: Days[]; wide: Days[] }>();
const timeAt = (p: PackPlayer, club: string) => {
  const key = `${club}|${p.id}`;
  if (!cache.has(key)) {
    const rows = rowsAt.get(key) ?? [];
    const stints = stintsAt(p, club);
    const loans = loansOf(p).filter(
      (l) => !p.clubs.some((c) => c.club === club && c.loan && c.from === l.from),
    );
    // Days in a match-day squad are sure days at the club, under either reading.
    const played = spansAt.get(key) ?? [];
    cache.set(key, {
      sure: [...surePresence(stints, rows, loans, today), ...played],
      wide: [...presence(stints, rows, today), ...played],
    });
  }
  return cache.get(key)!;
};

const out: [string, string, Together, string][] = [];
const moves = new Map<string, number>(); // "old → new"
for (const [a, b, kind, oldWhy] of verdicts) {
  if (kind === "linked") continue;
  const pa = byId.get(a)!;
  const pb = byId.get(b)!;
  const shared = sharedClubs(pa, pb, nowYear);
  let verdict: Together = "not linked";
  let why = "never at a shared club at the same time";
  for (const c of shared) {
    const ta = timeAt(pa, c);
    const tb = timeAt(pb, c);
    const t = together(ta.sure, tb.sure, ta.wide, tb.wide);
    const name = pa.clubs.find((x) => x.club === c)!.name;
    if (t === "linked") {
      verdict = "linked";
      why = `surely at ${name} together`;
      break;
    }
    if (t === "unsure") {
      verdict = "unsure";
      why = fetched.has(c)
        ? `${name}: dates on season pages too loose`
        : `${name}: no season pages`;
    }
  }
  out.push([a, b, verdict, why]);
  const k = `${kind} → ${verdict}`;
  moves.set(k, (moves.get(k) ?? 0) + 1);
  void oldWhy;
}

saveGz("club-verdicts.json.gz", {
  meta: {
    rule: "Same men's senior club squad at the same time (overlapping dates, neither away on loan).",
    built: now.toISOString().slice(0, 10),
    source:
      "Derived from Wikipedia club season pages (CC BY-SA): transfer and loan dates. Pairs API-Football proved linked are not included and stay linked.",
  },
  verdicts: out,
});

const count = (v: Together) => out.filter((x) => x[2] === v).length;
const reasons = new Map<string, number>();
for (const x of out) {
  if (x[2] !== "unsure") continue;
  const r = x[3].replace(/^[^:]+: /, "");
  reasons.set(r, (reasons.get(r) ?? 0) + 1);
}
const name = (q: string) => byId.get(q)?.name ?? q;
const lines = [
  "# Club season-page check (rule: same senior squad at the same time)",
  "",
  `Built ${now.toISOString().slice(0, 10)}. ${clubs.length} clubs, ${clubs.reduce((n, c) => n + c.seasons.filter((s) => s.found).length, 0)} season pages read.`,
  `Pairs redone: ${out.length} (everything API-Football did not prove linked).`,
  `Wikidata dated rows used: ${wdRows}. AI date rows used: ${aiRows}.`,
  `API-Football facts used: ${spansAt.size ? `${spansAt.size} player-club squad records, ${afMoves} transfer moves` : "none (run the match-day job to add them)"}.`,
  "",
  "| Result | Pairs |",
  "|---|---:|",
  `| Linked | ${count("linked")} |`,
  `| Not linked | ${count("not linked")} |`,
  `| Unsure | ${count("unsure")} |`,
  "",
  "## Moves from the old result",
  "",
  "| Old → new | Pairs |",
  "|---|---:|",
  ...[...moves].sort((x, y) => y[1] - x[1]).map(([k, n]) => `| ${k} | ${n} |`),
  "",
  "## Why pairs stay unsure",
  "",
  ...[...reasons].sort((x, y) => y[1] - x[1]).map(([r, n]) => `- ${r}: ${n}`),
  "",
  "## Examples",
  "",
  ...(["linked", "not linked", "unsure"] as Together[]).flatMap((v) => [
    `**${v}:** ` +
      out
        .filter((x) => x[2] === v)
        .slice(0, 8)
        .map(([a, b, , w]) => `${name(a)} – ${name(b)} (${w})`)
        .join("; "),
    "",
  ]),
];
mkdirSync("review", { recursive: true });
writeFileSync("review/club-seasons-report.md", lines.join("\n"));
console.log(lines.join("\n"));
