/**
 * Settle unsure pairs with club season pages: a pair is "not linked" when, at
 * every club they share, their times there never meet during a season. Writes
 * raw/club-verdicts.json.gz (yes/no facts) and review/club-seasons-report.md.
 * Run: pnpm --filter @cylt/pipeline club-seasons (after club-seasons:fetch).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { DAY, dateRange } from "../spike/dates";
import { loadGz, saveGz } from "../wikidata/raw";
import type { Days } from "./club-presence";
import { neverTogether, offSeasons, presence } from "./club-presence";
import type { PackPlayer } from "./club-pairs";
import { sharedClubs, stintsAt } from "./club-pairs";
import type { ClubSeasons } from "./fetch/club-seasons";

const pack = loadGz<{ players: PackPlayer[] }>("links.json.gz");
const byId = new Map(pack.players.map((p) => [p.id, p]));
const verdicts = loadGz<{ verdicts: [string, string, string, string][] }>(
  "matchday-verdicts.json.gz",
).verdicts;
const clubs = loadGz<ClubSeasons[]>("club-seasons.json.gz");
const now = new Date();
const nowYear = now.getUTCFullYear();
const today = dateRange(now.toISOString().slice(0, 10), DAY)![0];

const byClub = new Map(
  clubs.map((c) => {
    const rows = c.seasons.flatMap((s) => s.rows);
    return [c.club, { title: c.clubTitle, rows, off: offSeasons(c.seasons) }] as const;
  }),
);
const cache = new Map<string, Days[]>();
const timeAt = (p: PackPlayer, club: string) => {
  const key = `${p.id}|${club}`;
  if (!cache.has(key)) {
    const c = byClub.get(club)!;
    cache.set(
      key,
      presence(
        stintsAt(p, club),
        c.rows.filter((r) => r.player === p.id),
        today,
      ),
    );
  }
  return cache.get(key)!;
};

const settled: [string, string, string, string][] = [];
const perClub = new Map<string, { unsure: number; ruledOut: number; otherClub: number }>();
for (const [a, b, kind] of verdicts) {
  if (kind !== "unsure") continue;
  const pa = byId.get(a)!;
  const pb = byId.get(b)!;
  const shared = sharedClubs(pa, pb, nowYear);
  const fetched = shared.filter((c) => byClub.has(c));
  for (const c of fetched) {
    const s = perClub.get(c) ?? { unsure: 0, ruledOut: 0, otherClub: 0 };
    s.unsure++;
    const apart = neverTogether(timeAt(pa, c), timeAt(pb, c), byClub.get(c)!.off);
    if (apart && fetched.length === shared.length) s.ruledOut++;
    else if (apart) s.otherClub++;
    perClub.set(c, s);
  }
  if (!fetched.length || fetched.length < shared.length) continue;
  if (fetched.every((c) => neverTogether(timeAt(pa, c), timeAt(pb, c), byClub.get(c)!.off))) {
    settled.push([
      a,
      b,
      "not linked",
      `never at ${fetched.map((c) => byClub.get(c)!.title).join(", ")} at the same time (season pages)`,
    ]);
  }
}

saveGz("club-verdicts.json.gz", {
  meta: {
    rule: "Not linked when, at every shared club, their times there never meet during a season.",
    built: now.toISOString().slice(0, 10),
    source: "Derived from Wikipedia club season pages (CC BY-SA): transfer, loan and match dates.",
  },
  verdicts: settled,
});

const name = (q: string) => byId.get(q)?.name ?? q;
const lines = [
  "# Club season-page check",
  "",
  `Built ${now.toISOString().slice(0, 10)}. Unsure pairs (after API-Football) checked against Wikipedia season pages.`,
  "",
  "| Club | Pages found | Unsure pairs there | Now not linked | Apart here, but they share another club |",
  "|---|---:|---:|---:|---:|",
  ...clubs.map((c) => {
    const s = perClub.get(c.club) ?? { unsure: 0, ruledOut: 0, otherClub: 0 };
    return `| ${c.clubTitle} | ${c.seasons.filter((x) => x.found).length} | ${s.unsure} | ${s.ruledOut} | ${s.otherClub} |`;
  }),
  "",
  `Total now not linked: ${settled.length}.`,
  "",
  "## Examples",
  "",
  ...settled.slice(0, 25).map(([a, b]) => `- ${name(a)} – ${name(b)}`),
  "",
];
mkdirSync("review", { recursive: true });
writeFileSync("review/club-seasons-report.md", lines.join("\n"));
console.log(lines.join("\n"));
