/**
 * Build the checked player list and pair verdicts for the top players.
 * Offline: reads pipeline/raw and pipeline/review, writes pipeline/raw/links.json.gz.
 * Run: pnpm --filter @cylt/pipeline links
 */
import { readFileSync } from "node:fs";
import type { RawPlayer, RawStint, RawTeam } from "../wikidata/raw";
import { loadGz, saveGz } from "../wikidata/raw";
import type { AuditPage } from "./fetch/fetch";
import type { SeasonPage } from "./fetch/seasons";
import { wikiStints } from "./pairs";
import { parseReviews } from "./reviewed";
import { touchDecider } from "./touch";
import { buildPairTable, largestGroup } from "./verdicts";
import { wikidataDates } from "./wikidata-dates";

const nowYear = new Date().getUTCFullYear();
const pages = loadGz<AuditPage[]>("wikipedia-audit.json.gz");
const seasons = loadGz<SeasonPage[]>("season-transfers.json.gz");
const reviews = parseReviews(
  readFileSync(new URL("../../review/one-year-pairs.csv", import.meta.url), "utf8"),
);
const raw = new Map(loadGz<RawPlayer[]>("players.json.gz").map((p) => [p.id, p]));

const stints = wikiStints(pages);
const teams = new Map(loadGz<RawTeam[]>("teams.json.gz").map((t) => [t.id, t]));
const wdDates = wikidataDates(stints, loadGz<RawStint[]>("stints.json.gz"), teams);
const table = buildPairTable(
  stints,
  nowYear,
  touchDecider(stints, seasons, reviews, nowYear, wdDates),
);
const all = pages.map((p) => p.player);
const keep = largestGroup(all, table.links.keys());
const players = pages.filter((p) => keep.has(p.player));
const index = new Map(players.map((p, i) => [p.player, i]));
const clubName = new Map<string, string>();
for (const p of pages) for (const r of p.rows) if (r.clubQid) clubName.set(r.clubQid, r.clubText);

const inGroup = (key: string) => key.split("|").map((p) => index.get(p));
const links = [...table.links]
  .map(([key, l]) => [...inGroup(key), l.club, l.from, l.to])
  .filter((r) => r[0] !== undefined && r[1] !== undefined);
const unsure = [...table.unsure]
  .map(inGroup)
  .filter((r) => r[0] !== undefined && r[1] !== undefined);

saveGz("links.json.gz", {
  meta: {
    rule: "Linked only if proven: a full shared season with no loan away covering it, or season-page dates, or a confirmed hand review. Unsure pairs never count.",
    built: new Date().toISOString().slice(0, 10),
    sources: "English Wikipedia and Wikidata (CC BY-SA)",
  },
  players: players.map((p) => {
    const r = raw.get(p.player);
    return {
      id: p.player,
      name: r?.name ?? p.title?.replace(/ \(.*\)$/, "") ?? p.player,
      wikipedia: p.title,
      birth: r?.birth ?? null,
      nationality: r?.nationality ?? null,
      position: r?.position ?? null,
      fame: r?.sitelinks ?? 0,
      clubs: stints
        .filter((s) => s.player === p.player)
        .map((s) => ({
          club: s.clubQid,
          name: clubName.get(s.clubQid) ?? s.clubTitle,
          from: s.startYear,
          to: s.endYear,
          loan: s.loan,
        })),
    };
  }),
  links,
  unsure,
});

const n = players.length;
const missing = (f: "birth" | "nationality" | "position") =>
  players.filter((p) => !raw.get(p.player)?.[f]).length;
console.log(
  [
    `Players: ${all.length} checked, ${n} kept (one connected group); ${all.length - n} dropped.`,
    `Missing details among kept: birth ${missing("birth")}, nationality ${missing("nationality")}, position ${missing("position")}.`,
    `Pairs among kept players: ${(n * (n - 1)) / 2}.`,
    `- linked: ${links.length}`,
    `- unsure: ${unsure.length}`,
    `- not linked: ${(n * (n - 1)) / 2 - links.length - unsure.length}`,
  ].join("\n"),
);
