/**
 * Fetch every Wikipedia season page of chosen clubs that the unsure pairs need,
 * and save only facts: dated transfer and loan rows (player id, in/out, loan,
 * dates) and the first and last day with a listed match. No article text.
 * Clubs come from CLUB_QIDS (comma-separated Wikidata ids; default Chelsea).
 * Needs the internet: runs in GitHub Actions (.github/workflows/data-club-seasons.yml).
 */
import { loadGz, saveGz } from "../../wikidata/raw";
import type { ClubSeason } from "../club-presence";
import type { PackPlayer } from "../club-pairs";
import { sharedClubs, yearsNeeded } from "../club-pairs";
import { matchDays, parseTransfers, seasonTitles } from "../seasons";
import type { AuditPage } from "./fetch";
import { titleQids, wikitexts } from "./wiki";

export interface ClubSeasons {
  club: string;
  clubTitle: string;
  seasons: ClubSeason[];
}

/** "2013–14 Chelsea F.C. season" → 2013; a calendar-year title → null. */
function startYear(title: string): number | null {
  const m = title.match(/^(\d{4})[–-]\d{2,4} /);
  return m ? Number(m[1]) : null;
}

async function main() {
  const clubs = (process.env.CLUB_QIDS || "Q9616").split(",").map((s) => s.trim());
  const pack = loadGz<{ players: PackPlayer[] }>("links.json.gz");
  const byId = new Map(pack.players.map((p) => [p.id, p]));
  const unsure = loadGz<{ verdicts: [string, string, string, string][] }>(
    "matchday-verdicts.json.gz",
  )
    .verdicts.filter((v) => v[2] === "unsure")
    .map(([a, b]) => [byId.get(a)!, byId.get(b)!] as [PackPlayer, PackPlayer]);
  const nowYear = new Date().getUTCFullYear();

  // Club title as Wikipedia player pages link it (most common spelling).
  const titleCount = new Map<string, Map<string, number>>();
  for (const page of loadGz<AuditPage[]>("wikipedia-audit.json.gz")) {
    for (const r of page.rows) {
      if (!r.clubQid || !r.clubTitle || !clubs.includes(r.clubQid)) continue;
      const m = titleCount.get(r.clubQid) ?? new Map<string, number>();
      m.set(r.clubTitle, (m.get(r.clubTitle) ?? 0) + 1);
      titleCount.set(r.clubQid, m);
    }
  }

  const known = new Set(pack.players.map((p) => p.id));
  const out: ClubSeasons[] = [];
  for (const club of clubs) {
    const counts = titleCount.get(club);
    if (!counts) {
      console.warn(`${club}: no club title found; skipped`);
      continue;
    }
    const clubTitle = [...counts].sort((a, b) => b[1] - a[1])[0]![0];
    const pairs = unsure.filter(([a, b]) => sharedClubs(a, b, nowYear).includes(club));
    const titles = [
      ...new Set(yearsNeeded(pairs, club, nowYear).flatMap((y) => seasonTitles(clubTitle, y))),
    ];
    console.log(`${clubTitle}: ${pairs.length} unsure pairs → ${titles.length} season titles`);
    const texts = await wikitexts(titles);
    const parsed = titles.map((title) => {
      const text = texts.get(title) ?? "";
      const sy = startYear(title);
      const days = matchDays(text);
      return {
        title,
        sy,
        found: texts.has(title),
        days,
        rows: parseTransfers(text, sy ? sy + 1 : undefined),
      };
    });
    const qids = await titleQids([
      ...new Set(parsed.flatMap((p) => p.rows.flatMap((r) => r.links))),
    ]);
    const seasons: ClubSeason[] = parsed.map((p) => ({
      title: p.title,
      startYear: p.sy,
      found: p.found,
      ...(p.days.length ? { first: p.days[0], last: p.days.at(-1) } : {}),
      rows: p.rows.flatMap((r) => {
        const player = r.links.map((l) => qids.get(l)).find((q) => q && known.has(q));
        if (!player) return [];
        return [
          {
            player,
            dir: r.dir,
            loan: r.loan,
            date: r.date,
            ...(r.until ? { until: r.until } : {}),
          },
        ];
      }),
    }));
    const found = seasons.filter((s) => s.found);
    console.log(
      `${clubTitle}: ${found.length} pages found, ${found.filter((s) => s.first).length} with matches, ` +
        `${seasons.reduce((n, s) => n + s.rows.length, 0)} rows, ` +
        `${seasons.reduce((n, s) => n + s.rows.filter((r) => r.until).length, 0)} loans with end dates`,
    );
    out.push({ club, clubTitle, seasons });
  }
  saveGz("club-seasons.json.gz", out);
}

await main();
