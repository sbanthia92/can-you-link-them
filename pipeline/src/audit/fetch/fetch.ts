/**
 * Fetch English Wikipedia pages for the top players by fame and save only the
 * facts needed to audit our Wikidata stints (no article text).
 * Needs the internet: runs in GitHub Actions (.github/workflows/data-audit.yml).
 */
import type { RawPlayer } from "../../wikidata/raw";
import { loadGz, saveGz } from "../../wikidata/raw";
import { chunk } from "../../wikidata/sparql";
import type { InfoboxRow } from "../parse";
import { isFootballBio, monthMentions, parseSeniorRows } from "../parse";

const TOP = Number(process.env.AUDIT_TOP ?? 200);
/** Fetch extra players so that TOP remain after dropping non-footballers. */
const POOL = Math.ceil(TOP * 1.15) + 20;
const UA = "football-puzzle-data-pipeline/0.1 (open-source; data audit)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface AuditPage {
  player: string;
  title: string | null;
  rows: (InfoboxRow & { clubQid: string | null })[];
  months: { clubQid: string; month: number; year: number; verb: string }[];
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

/** Player Wikidata id → English Wikipedia title. */
async function enwikiTitles(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const batch of chunk(ids, 50)) {
    const json = (await getJson(
      "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&sitefilter=enwiki&ids=" +
        batch.join("|"),
    )) as { entities: Record<string, { sitelinks?: { enwiki?: { title: string } } }> };
    for (const [id, e] of Object.entries(json.entities)) {
      const t = e.sitelinks?.enwiki?.title;
      if (t) out.set(id, t);
    }
  }
  return out;
}

/** Wikipedia title → wikitext. Follows "continue" when a batch is too big for one reply. */
async function wikitexts(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const batch of chunk(titles, 20)) {
    let cont: Record<string, string> = {};
    for (;;) {
      const json = (await getJson(
        "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=revisions&rvprop=content&rvslots=main&titles=" +
          encodeURIComponent(batch.join("|")) +
          Object.entries(cont)
            .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`)
            .join(""),
      )) as {
        continue?: Record<string, string>;
        query: {
          normalized?: { from: string; to: string }[];
          pages: { title: string; revisions?: { slots: { main: { content: string } } }[] }[];
        };
      };
      const back = new Map((json.query.normalized ?? []).map((n) => [n.to, n.from]));
      for (const p of json.query.pages) {
        const text = p.revisions?.[0]?.slots.main.content;
        if (text) out.set(back.get(p.title) ?? p.title, text);
      }
      if (!json.continue) break;
      cont = json.continue;
    }
    console.log(`pages: ${out.size}/${titles.length}`);
  }
  return out;
}

/** Wikipedia titles (any, following redirects) → Wikidata ids. */
async function titleQids(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const batch of chunk(titles, 50)) {
    const json = (await getJson(
      "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=" +
        encodeURIComponent(batch.join("|")),
    )) as {
      query: {
        normalized?: { from: string; to: string }[];
        redirects?: { from: string; to: string }[];
        pages: { title: string; pageprops?: { wikibase_item?: string } }[];
      };
    };
    const q = json.query;
    const byTitle = new Map(q.pages.map((p) => [p.title, p.pageprops?.wikibase_item]));
    const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
    const redir = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
    for (const t of batch) {
      const n = norm.get(t) ?? t;
      const qid = byTitle.get(redir.get(n) ?? n);
      if (qid) out.set(t, qid);
    }
  }
  return out;
}

async function main() {
  const players = loadGz<RawPlayer[]>("players.json.gz")
    .sort((a, b) => b.sitelinks - a.sitelinks)
    .slice(0, POOL);
  const titles = await enwikiTitles(players.map((p) => p.id));
  const texts = await wikitexts([...titles.values()]);

  // Keep the TOP most famous players whose article is a football biography with clubs.
  const parsed = players
    .map((p) => {
      const title = titles.get(p.id) ?? null;
      const text = title ? (texts.get(title) ?? "") : "";
      return {
        player: p.id,
        title,
        footballer: isFootballBio(text),
        rows: parseSeniorRows(text),
        mentions: monthMentions(text),
      };
    })
    .filter((p) => p.footballer && p.rows.length > 0)
    .slice(0, TOP);
  console.log(`kept ${parsed.length} footballers from ${players.length} candidates`);
  const allTitles = new Set<string>();
  for (const p of parsed) {
    for (const r of p.rows) if (r.clubTitle) allTitles.add(r.clubTitle);
    for (const m of p.mentions) allTitles.add(m.clubTitle);
  }
  console.log(`resolving ${allTitles.size} linked titles to Wikidata ids`);
  const qids = await titleQids([...allTitles]);

  const pages: AuditPage[] = parsed.map((p) => ({
    player: p.player,
    title: p.title,
    rows: p.rows.map((r) => ({
      ...r,
      clubQid: r.clubTitle ? (qids.get(r.clubTitle) ?? null) : null,
    })),
    months: p.mentions
      .filter((m) => qids.has(m.clubTitle))
      .map((m) => ({
        clubQid: qids.get(m.clubTitle)!,
        month: m.month,
        year: m.year,
        verb: m.verb,
      })),
  }));
  saveGz("wikipedia-audit.json.gz", pages);
  const withRows = pages.filter((p) => p.rows.length).length;
  console.log(`saved ${pages.length} players (${withRows} with infobox clubs)`);
}

await main();
