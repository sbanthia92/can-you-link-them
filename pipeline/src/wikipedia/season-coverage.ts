/**
 * Measuring only, no data changes: for each top 5 league club season from
 * 2005-06 to 2009-10, does English Wikipedia have a club season page with a
 * squad table of appearances? Those tables could extend the teammate rule
 * ("appeared for the same club in the same season") before 2010-11.
 * Writes pipeline/review/wikipedia-coverage.md. Runs in GitHub Actions.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { ApiFootball } from "../apifootball/client";
import { TOP5 } from "../apifootball/season";

const WIKI = "https://en.wikipedia.org/w/api.php";
const UA = "FiveASideLink-data-check/1.0 (season coverage)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function wiki(params: Record<string, string>): Promise<any> {
  const url = `${WIKI}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: { "user-agent": UA } });
    if (r.ok) return r.json();
    await sleep(2000 * (i + 1));
  }
  throw new Error(`Wikipedia failed: ${url}`);
}

const dash = (s: number) => `${s}–${String(s + 1).slice(2)}`;

/** Words that identify the club in a page title ("Manchester United" -> manchester, united). */
const words = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b(fc|cf|ac|as|ss|sc|afc|club|de|calcio|1\.)\b/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

export async function findPage(club: string, season: number): Promise<string | null> {
  const res = await wiki({
    action: "query",
    list: "search",
    srsearch: `"${dash(season)}" ${club} season`,
    srlimit: "8",
    srnamespace: "0",
  });
  const want = words(club);
  for (const hit of res.query?.search ?? []) {
    const t: string = hit.title;
    const tw = words(t);
    if (t.startsWith(dash(season)) && /season$/i.test(t) && want.some((w) => tw.includes(w)))
      return t;
  }
  return null;
}

/** Players listed in the page's squad statistics / appearances section. */
export function squadTable(wikitext: string): number {
  const sections = wikitext.split(/\n(?===)/);
  let best = 0;
  for (const s of sections) {
    const head = s.split("\n", 1)[0] ?? "";
    if (!/statistic|appearance|squad|player/i.test(head)) continue;
    if (!/(apps|appearances|\{\{\s*(fs|football squad))/i.test(s)) continue;
    const names = new Set(
      [...s.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)]
        .map((m) => m[1]!.trim())
        .filter((n) => !/^(file|image|category):/i.test(n) && /\s/.test(n)),
    );
    best = Math.max(best, names.size);
  }
  return best;
}

async function main() {
  const api = ApiFootball.fromEnv(process.env.AF_CACHE ?? ".cache/apifootball");
  const rows: {
    league: string;
    season: number;
    club: string;
    page: string | null;
    players: number;
  }[] = [];
  for (const [id, league] of Object.entries(TOP5))
    for (let s = 2005; s <= 2009; s++) {
      const teams = (await api.get<{ team: { name: string } }>("/teams", { league: id, season: s }))
        .response;
      for (const t of teams) {
        const page = await findPage(t.team.name, s);
        let players = 0;
        if (page) {
          const p = await wiki({ action: "parse", page, prop: "wikitext" });
          players = squadTable(p.parse?.wikitext ?? "");
        }
        rows.push({ league, season: s, club: t.team.name, page, players });
        await sleep(200);
      }
      console.log(`${league} ${dash(s)}: ${teams.length} clubs`);
    }
  const usable = (r: (typeof rows)[number]) => r.players >= 15;
  const lines = [
    "# Wikipedia club season pages, 2005-06 to 2009-10 (coverage check)",
    "",
    `Club seasons: ${rows.length}; with a page: ${rows.filter((r) => r.page).length}; with a usable squad table (15+ players): ${rows.filter(usable).length}.`,
    "",
    "| League | Seasons | Club seasons | With page | Usable table |",
    "|---|---|---|---|---|",
    ...Object.values(TOP5).map((l) => {
      const r = rows.filter((x) => x.league === l);
      return `| ${l} | 2005-06 to 2009-10 | ${r.length} | ${r.filter((x) => x.page).length} | ${r.filter(usable).length} |`;
    }),
    "",
    "## Every club season",
    "",
    "| League | Season | Club | Page | Players in table |",
    "|---|---|---|---|---|",
    ...rows.map(
      (r) => `| ${r.league} | ${dash(r.season)} | ${r.club} | ${r.page ?? "none"} | ${r.players} |`,
    ),
  ];
  mkdirSync("review", { recursive: true });
  writeFileSync("review/wikipedia-coverage.md", lines.join("\n") + "\n");
  console.log(lines.slice(0, 12).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
