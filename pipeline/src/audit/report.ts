/**
 * Audit report: compares our Wikidata stints with Wikipedia facts for the top players.
 * Offline: reads pipeline/raw. Run: pnpm --filter @cylt/pipeline audit
 */
import type { RawPlayer, RawStint, RawTeam } from "../wikidata/raw";
import { loadGz } from "../wikidata/raw";
import type { Finding } from "./compare";
import { compareClubs } from "./compare";
import type { AuditPage } from "./fetch/fetch";

const players = new Map(loadGz<RawPlayer[]>("players.json.gz").map((p) => [p.id, p]));
const teams = new Map(loadGz<RawTeam[]>("teams.json.gz").map((t) => [t.id, t]));
const stintsBy = new Map<string, RawStint[]>();
for (const s of loadGz<RawStint[]>("stints.json.gz")) {
  stintsBy.set(s.player, [...(stintsBy.get(s.player) ?? []), s]);
}
const pages = loadGz<AuditPage[]>("wikipedia-audit.json.gz");

const KINDS: Finding["kind"][] = [
  "wrong",
  "missing",
  "childhood",
  "extra",
  "startYear",
  "endYear",
  "startMonth",
  "endMonth",
];
const byKind = new Map<string, { players: Set<string>; items: number; examples: string[] }>(
  KINDS.map((k) => [k, { players: new Set(), items: 0, examples: [] }]),
);
const fixPlayers = new Set<string>();
const monthPlayers = new Set<string>();
let audited = 0;
for (const page of pages) {
  if (!page.rows.length) continue;
  audited++;
  const p = players.get(page.player)!;
  const findings = compareClubs(
    stintsBy.get(page.player) ?? [],
    page.rows,
    page.months,
    teams,
    Number(p.birth.slice(0, 4)),
  );
  for (const f of findings) {
    const k = byKind.get(f.kind)!;
    k.players.add(p.id);
    k.items++;
    if (k.examples.length < 6) k.examples.push(`${p.name}: ${f.detail}`);
    if (f.kind.endsWith("Month")) monthPlayers.add(p.id);
    else fixPlayers.add(p.id);
  }
}
const out = [
  `Audited ${audited} of ${pages.length} top players (others had no infobox clubs).`,
  `Players needing a club or year fix: ${fixPlayers.size}. Players where Wikipedia gives a month we lack: ${monthPlayers.size}.`,
  "",
  "| Fix | Players | Items |",
  "| --- | ---: | ---: |",
  ...KINDS.map((k) => `| ${k} | ${byKind.get(k)!.players.size} | ${byKind.get(k)!.items} |`),
  "",
  ...KINDS.flatMap((k) => [`${k}:`, ...byKind.get(k)!.examples.map((e) => `- ${e}`), ""]),
];
console.log(out.join("\n"));
