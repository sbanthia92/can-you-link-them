/**
 * Season-page check report: how many one-year (touch) pairs among the audited
 * players the transfer dates prove, rule out or leave unproven.
 * Offline: reads pipeline/raw. Run: pnpm --filter @cylt/pipeline seasons
 */
import type { RawPlayer } from "../wikidata/raw";
import { loadGz } from "../wikidata/raw";
import type { AuditPage } from "./fetch/fetch";
import type { SeasonPage } from "./fetch/seasons";
import type { WikiStint } from "./pairs";
import { classifyPairs, wikiStints } from "./pairs";
import type { CheckResult, PlayerTransfers } from "./seasons";
import { bestResult, checkTouch } from "./seasons";

const nowYear = new Date().getUTCFullYear();
const pages = loadGz<AuditPage[]>("wikipedia-audit.json.gz");
const seasons = loadGz<SeasonPage[]>("season-transfers.json.gz");
const names = new Map(loadGz<RawPlayer[]>("players.json.gz").map((p) => [p.id, p.name ?? p.id]));

const stints = wikiStints(pages);
const { kinds, touches } = classifyPairs(stints, nowYear);

// player|club → dated transfers from every season page of that club.
const transfers = new Map<string, PlayerTransfers>();
for (const page of seasons) {
  for (const r of page.rows) {
    if (!r.date) continue;
    const key = `${r.player}|${page.clubQid}`;
    const t = transfers.get(key) ?? { in: [], out: [] };
    if (!t[r.dir].some((d) => d.date === r.date!.date)) t[r.dir].push(r.date);
    transfers.set(key, t);
  }
}

// A loan row elsewhere covering the year means the player was away for part of it.
const loansBy = new Map<string, WikiStint[]>();
for (const s of stints) if (s.loan) loansBy.set(s.player, [...(loansBy.get(s.player) ?? []), s]);
const awayOnLoan = (player: string, clubQid: string, year: number) =>
  (loansBy.get(player) ?? []).some(
    (l) => l.clubQid !== clubQid && l.startYear <= year && (l.endYear ?? nowYear) >= year,
  );

const counts: Record<CheckResult, number> = { proven: 0, none: 0, unproven: 0 };
const examples: Record<CheckResult, string[]> = { proven: [], none: [], unproven: [] };
for (const [key, list] of touches) {
  const results = list.map((t) =>
    checkTouch(
      t,
      {
        a: transfers.get(`${t.a.player}|${t.a.clubQid}`),
        b: transfers.get(`${t.b.player}|${t.b.clubQid}`),
      },
      nowYear,
      {
        a: awayOnLoan(t.a.player, t.a.clubQid, t.year),
        b: awayOnLoan(t.b.player, t.b.clubQid, t.year),
      },
    ),
  );
  const r = bestResult(results);
  counts[r]++;
  const t = list[0]!;
  if (examples[r].length < 8) {
    examples[r].push(
      `${names.get(t.a.player)} / ${names.get(t.b.player)}: ${t.a.clubTitle} ${t.year}`,
    );
  }
  void key;
}

const found = seasons.filter((p) => p.found);
const full = [...kinds.values()].filter((k) => k === "full").length;
const out = [
  `Season pages: ${found.length} of ${seasons.length} titles exist; ${found.filter((p) => p.rows.length).length} have dated transfer rows.`,
  `Pairs: ${full} share a full season; ${touches.size} share only one year.`,
  "",
  "| One-year pairs | Count |",
  "| --- | ---: |",
  `| Proven by transfer dates | ${counts.proven} |`,
  `| Ruled out by transfer dates | ${counts.none} |`,
  `| Still unproven | ${counts.unproven} |`,
  "",
  ...(["proven", "none", "unproven"] as const).flatMap((k) => [
    `${k}:`,
    ...examples[k].map((e) => `- ${e}`),
    "",
  ]),
];
console.log(out.join("\n"));
