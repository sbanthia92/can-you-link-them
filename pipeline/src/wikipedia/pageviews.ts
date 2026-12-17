/* eslint-disable @typescript-eslint/no-explicit-any -- loose Wikidata/Wikimedia JSON */
/**
 * How well-known each player is to English-speaking fans: English Wikipedia
 * page views over the last 12 full months. Used to pick puzzle start and end
 * players (issue #139). Writes pipeline/raw/pageviews.json as { wikidataId: views }.
 * Run: pnpm --filter @cylt/pipeline pageviews [--top 3000]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { loadGamePack } from "../puzzles/puzzles";

const UA = "FiveASideLink-data/1.0 (puzzle player fame; hello@fiveasidelink.com)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string): Promise<any> {
  for (let i = 0; i < 8; i++) {
    const r = await fetch(url, { headers: { "user-agent": UA, "api-user-agent": UA } });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    const after = Number(r.headers.get("retry-after")) || 15 * (i + 1);
    console.warn(`HTTP ${r.status}; waiting ${after}s`);
    await sleep(after * 1000);
  }
  throw new Error(`Failed: ${url}`);
}

/** English Wikipedia titles for Wikidata ids, 50 per call. */
async function enTitles(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 50) {
    const q = new URLSearchParams({
      action: "wbgetentities",
      ids: ids.slice(i, i + 50).join("|"),
      props: "sitelinks",
      sitefilter: "enwiki",
      format: "json",
    });
    const j = await getJson(`https://www.wikidata.org/w/api.php?${q}`);
    for (const [id, e] of Object.entries<any>(j?.entities ?? {})) {
      const t = e?.sitelinks?.enwiki?.title;
      if (t) out.set(id, t);
    }
    await sleep(1500);
  }
  return out;
}

/** YYYYMMDD of the first day of the month `back` months before this one. */
function monthStart(back: number): string {
  const d = new Date();
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));
  return m.toISOString().slice(0, 10).replaceAll("-", "");
}

async function views(title: string): Promise<number> {
  const art = encodeURIComponent(title.replaceAll(" ", "_"));
  const url =
    "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/" +
    `all-access/user/${art}/monthly/${monthStart(12)}/${monthStart(1)}`;
  const j = await getJson(url);
  return (j?.items ?? []).reduce((s: number, it: any) => s + (it.views ?? 0), 0);
}

const { values } = parseArgs({ options: { top: { type: "string", default: "3000" } } });
const pack = loadGamePack();
// Most famous by number of Wikipedia languages first; only players with links.
const ids: string[] = [];
for (let i = 0; i < pack.players.length && ids.length < Number(values.top); i++)
  if (pack.offsets[i + 1]! > pack.offsets[i]!) ids.push(pack.players[i]!.id);

// Work in progress is saved, so a stopped run carries on where it left off.
const work = new URL("../../.cache/pageviews-work.json", import.meta.url);
const saved: { titles: Record<string, string>; views: Record<string, number> } = existsSync(work)
  ? JSON.parse(readFileSync(work, "utf8"))
  : { titles: {}, views: {} };
const save = () => writeFileSync(work, JSON.stringify(saved));
const missing = ids.filter((id) => !(id in saved.titles));
if (missing.length) {
  for (const [id, t] of await enTitles(missing)) saved.titles[id] = t;
  for (const id of missing) saved.titles[id] ??= "";
  save();
}
const list = ids.filter((id) => saved.titles[id] && !(id in saved.views));
console.log(`${list.length} players left to fetch`);
for (let i = 0; i < list.length; i += 8) {
  const part = list.slice(i, i + 8);
  const got = await Promise.all(part.map((id) => views(saved.titles[id]!)));
  part.forEach((id, k) => (saved.views[id] = got[k]!));
  save();
  if (i % 200 === 0) console.log(`${i} / ${list.length}`);
  await sleep(150);
}
const out: Record<string, number> = {};
for (const id of ids) if (id in saved.views) out[id] = saved.views[id]!;
const path = new URL("../../raw/pageviews.json", import.meta.url);
writeFileSync(path, JSON.stringify(out) + "\n");
console.log(`Wrote ${Object.keys(out).length} players to pipeline/raw/pageviews.json`);
