/** Wikipedia API helpers for Actions fetch jobs (polite: one call a second). */
import { chunk } from "../../wikidata/sparql";

const UA = "football-puzzle-data-pipeline/0.1 (open-source; data audit)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getJson(url: string): Promise<unknown> {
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
export async function wikitexts(titles: string[]): Promise<Map<string, string>> {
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
export async function titleQids(titles: string[]): Promise<Map<string, string>> {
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
