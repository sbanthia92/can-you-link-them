/**
 * Writes apps/web/public/data/numbers.json from Wikipedia's club season pages.
 * Pages are kept in pipeline/.cache, so a second run only asks for what is missing;
 * --refresh asks again for the newest season. Takes a few minutes the first time.
 * Run: pnpm --filter @cylt/pipeline numbers [--refresh]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { numbersFile, numbersOnPage, pageTitles, rightPage, squadNumbers } from "./shirt-numbers";

const DATA = "../apps/web/public/data/";
const CACHE = ".cache/season-pages.json";
const UA = "FiveASideLink-data/1.0 (shirt numbers)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Answer {
  query: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages: {
      title: string;
      revisions?: { slots: { main: { content: string } } }[];
    }[];
  };
}

/** Wikitext of up to 20 pages, by the title asked for. */
async function pages(titles: string[]): Promise<Map<string, { title: string; text: string }>> {
  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    const r = await fetch("https://en.wikipedia.org/w/api.php", {
      method: "POST",
      headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        action: "query",
        prop: "revisions",
        rvprop: "content",
        rvslots: "main",
        redirects: "1",
        format: "json",
        formatversion: "2",
        titles: titles.join("|"),
      }),
    });
    if (!r.ok) {
      const after = (Number(r.headers.get("retry-after")) || 10) + 2;
      console.warn(`HTTP ${r.status} from Wikipedia; waiting ${after}s`);
      await sleep(after * 1000);
      continue;
    }
    const { query } = (await r.json()) as Answer;
    const asked = new Map<string, string>();
    for (const x of [...(query.normalized ?? []), ...(query.redirects ?? [])])
      asked.set(x.to, asked.get(x.from) ?? x.from);
    const out = new Map<string, { title: string; text: string }>();
    for (const p of query.pages) {
      const text = p.revisions?.[0]?.slots.main.content;
      if (text) out.set(asked.get(p.title) ?? p.title, { title: p.title, text });
    }
    return out;
  }
  throw new Error("Wikipedia kept refusing");
}

async function main() {
  const { values } = parseArgs({ options: { refresh: { type: "boolean" } } });
  const latest = JSON.parse(readFileSync(`${DATA}latest.json`, "utf8")) as { file: string };
  const pack = JSON.parse(readFileSync(DATA + latest.file, "utf8")) as {
    players: [id: string, name: string][];
    clubs: string[];
    squads: [club: number, season: number, members: number[]][];
  };
  const squads = pack.squads.map(([club, season, gaps]) => {
    let at = 0;
    const members = gaps.map((g) => pack.players[(at += g)]!);
    return {
      club: pack.clubs[club]!,
      season,
      members: members.map(([id, name]) => ({ id, name })),
    };
  });
  const newest = Math.max(...squads.map((s) => s.season));

  /** Page text by title; null for a page that doesn't exist or isn't that season. */
  const cache: Record<string, string | null> = existsSync(CACHE)
    ? (JSON.parse(readFileSync(CACHE, "utf8")) as Record<string, string | null>)
    : {};
  const wanted = squads.flatMap((s) =>
    pageTitles(s.club, s.season)
      .filter((t) => !(t in cache) || (values.refresh && s.season === newest))
      .map((title) => ({ ...s, title })),
  );
  mkdirSync(".cache", { recursive: true });
  for (let i = 0; i < wanted.length; i += 20) {
    const batch = wanted.slice(i, i + 20);
    const got = await pages(batch.map((b) => b.title));
    for (const b of batch) {
      const page = got.get(b.title);
      cache[b.title] = page && rightPage(b.club, b.season, page.title) ? page.text : null;
    }
    writeFileSync(CACHE, JSON.stringify(cache));
    console.log(`${Math.min(i + 20, wanted.length)} of ${wanted.length} pages asked for`);
  }

  const rows: { id: string; club: string; season: number; no: number }[] = [];
  let covered = 0;
  const missing: string[] = [];
  for (const { club, season, members } of squads) {
    const text = pageTitles(club, season)
      .map((t) => cache[t])
      .find(Boolean);
    const numbers = text ? squadNumbers(members, numbersOnPage(text)) : new Map<string, number>();
    if (numbers.size >= 11) covered++;
    else missing.push(`${club} ${season}${text ? "" : " (no page)"}`);
    for (const [id, no] of numbers) rows.push({ id, club, season, no });
  }
  writeFileSync(`${DATA}numbers.json`, JSON.stringify(numbersFile(rows)) + "\n");
  const total = squads.reduce((n, s) => n + s.members.length, 0);
  console.log(`Club seasons with 11+ numbers: ${covered} of ${squads.length}`);
  console.log(`Player seasons with a number: ${rows.length} of ${total}`);
  console.log(`Fewer than 11: ${missing.join(", ")}`);
}

void main();
