/**
 * Fetch Wikipedia club season pages for pairs that only share one calendar year,
 * and save only their dated transfer rows (player id, in/out, loan, date).
 * Needs the internet: runs in GitHub Actions (.github/workflows/data-seasons.yml).
 */
import type { RawPlayer } from "../../wikidata/raw";
import { loadGz, saveGz } from "../../wikidata/raw";
import { chunk } from "../../wikidata/sparql";
import type { KnownDate } from "../pairs";
import { classifyPairs, wikiStints } from "../pairs";
import type { Direction } from "../seasons";
import { parseTransfers, seasonTitles } from "../seasons";
import type { AuditPage } from "./fetch";

const UA = "football-puzzle-data-pipeline/0.1 (open-source; data audit)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SeasonPage {
  /** Title we asked for; `found` is false if no such article exists. */
  title: string;
  clubQid: string;
  found: boolean;
  rows: { player: string; dir: Direction; loan: boolean; date: KnownDate | null }[];
}

async function getJson(url: string): Promise<unknown> {
  for (let i = 0; i < 6; i++) {
    await sleep(1000); // stay well under API rate limits
    const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
    if (res.ok) return res.json();
    const wait = Number(res.headers.get("retry-after")) || 10 * 2 ** i;
    console.warn(`HTTP ${res.status} for ${url.slice(0, 120)}; retry in ${wait}s`);
    await sleep(wait * 1000);
  }
  throw new Error(`gave up on ${url}`);
}

interface Query {
  normalized?: { from: string; to: string }[];
  redirects?: { from: string; to: string }[];
  pages: {
    title: string;
    missing?: boolean;
    pageprops?: { wikibase_item?: string };
    revisions?: { slots: { main: { content: string } } }[];
  }[];
}

/** Follow normalization and redirects from an asked title to the page title. */
function resolver(q: Query) {
  const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
  const redir = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
  return (t: string) => {
    const n = norm.get(t) ?? t;
    return redir.get(n) ?? n;
  };
}

/** Asked title → wikitext (following redirects and "continue" for big batches). */
async function wikitexts(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const batch of chunk(titles, 20)) {
    let cont: Record<string, string> = {};
    for (;;) {
      const json = (await getJson(
        "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=content&rvslots=main&titles=" +
          encodeURIComponent(batch.join("|")) +
          Object.entries(cont)
            .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`)
            .join(""),
      )) as { continue?: Record<string, string>; query: Query };
      const to = resolver(json.query);
      const byTitle = new Map(json.query.pages.map((p) => [p.title, p]));
      for (const t of batch) {
        const text = byTitle.get(to(t))?.revisions?.[0]?.slots.main.content;
        if (text) out.set(t, text);
      }
      if (!json.continue) break;
      cont = json.continue;
    }
    console.log(`season pages: ${out.size} found of ${titles.length}`);
  }
  return out;
}

/** Titles (following redirects) → Wikidata ids. */
async function titleQids(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const batch of chunk(titles, 50)) {
    const { query } = (await getJson(
      "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=" +
        encodeURIComponent(batch.join("|")),
    )) as { query: Query };
    const to = resolver(query);
    const byTitle = new Map(query.pages.map((p) => [p.title, p.pageprops?.wikibase_item]));
    for (const t of batch) {
      const qid = byTitle.get(to(t));
      if (qid) out.set(t, qid);
    }
  }
  return out;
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
