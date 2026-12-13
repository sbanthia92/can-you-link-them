/**
 * Fetch Wikipedia club season pages for pairs that only share one calendar year,
 * and save only their dated transfer rows (player id, in/out, loan, date).
 * Needs the internet: runs in GitHub Actions (.github/workflows/data-seasons.yml).
 */
import type { RawPlayer } from "../../wikidata/raw";
import { loadGz, saveGz } from "../../wikidata/raw";
import type { KnownDate } from "../pairs";
import { classifyPairs, wikiStints } from "../pairs";
import type { Direction } from "../seasons";
import { parseTransfers, seasonTitles } from "../seasons";
import type { AuditPage } from "./fetch";
import { titleQids, wikitexts } from "./wiki";

export interface SeasonPage {
  /** Title we asked for; `found` is false if no such article exists. */
  title: string;
  clubQid: string;
  found: boolean;
  rows: { player: string; dir: Direction; loan: boolean; date: KnownDate | null }[];
}

async function main() {
  const pages = loadGz<AuditPage[]>("wikipedia-audit.json.gz");
  const known = new Set(loadGz<RawPlayer[]>("players.json.gz").map((p) => p.id));
  const nowYear = new Date().getUTCFullYear();
  const { touches } = classifyPairs(wikiStints(pages), nowYear);

  const wanted = new Map<string, string>(); // season title → club qid
  for (const list of touches.values()) {
    for (const t of list) {
      for (const title of seasonTitles(t.a.clubTitle, t.year)) wanted.set(title, t.a.clubQid);
    }
  }
  console.log(`${touches.size} touch pairs → ${wanted.size} season titles`);
  const texts = await wikitexts([...wanted.keys()]);

  const parsed = [...wanted].map(([title, clubQid]) => ({
    title,
    clubQid,
    found: texts.has(title),
    rows: parseTransfers(texts.get(title) ?? ""),
  }));
  const links = new Set(parsed.flatMap((p) => p.rows.flatMap((r) => r.links)));
  console.log(`resolving ${links.size} linked titles to Wikidata ids`);
  const qids = await titleQids([...links]);

  const out: SeasonPage[] = parsed.map((p) => ({
    title: p.title,
    clubQid: p.clubQid,
    found: p.found,
    rows: p.rows.flatMap((r) => {
      // The row's player is its first link that is a known footballer.
      const player = r.links.map((l) => qids.get(l)).find((q) => q && known.has(q));
      return player ? [{ player, dir: r.dir, loan: r.loan, date: r.date }] : [];
    }),
  }));
  saveGz("season-transfers.json.gz", out);
  const found = out.filter((p) => p.found);
  console.log(
    `saved ${out.length} titles: ${found.length} found, ${found.filter((p) => p.rows.length).length} with transfer rows, ${out.reduce((n, p) => n + p.rows.length, 0)} rows`,
  );
}

await main();
