/** Fetch club rows from English Wikipedia infoboxes for the M1 spot check. */
import type { SpotCheckPage } from "./raw";

export const SPOT_CHECK_TITLES = [
  "Thierry Henry",
  "Erling Haaland",
  "Lionel Messi",
  "Cristiano Ronaldo",
  "Zlatan Ibrahimović",
  "Wayne Rooney",
  "Zinedine Zidane",
  "Ronaldinho",
  "Kylian Mbappé",
  "Andrea Pirlo",
  "David Beckham",
  "Neymar",
  "Robert Lewandowski",
  "Luka Modrić",
  "Gianluigi Buffon",
  "Steven Gerrard",
  "Didier Drogba",
  "Kaká",
  "Mohamed Salah",
  "Ronaldo (Brazilian footballer)",
];

/** Strip wiki markup from an infobox value: links, refs, templates, bold. */
export function cleanWikitext(s: string): string {
  return s
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

/** Read clubsN / yearsN pairs from a football biography infobox. */
export function parseInfoboxClubs(wikitext: string): { years: string; club: string }[] {
  const field = (name: string) => {
    // A value runs until the next "|" that is not inside [[...]] or {{...}}.
    const value = String.raw`((?:\[\[[^\]]*\]\]|\{\{[^}]*\}\}|[^|\n])*)`;
    const m = wikitext.match(new RegExp(String.raw`\|\s*${name}\s*=` + value));
    return m ? cleanWikitext(m[1]!) : null;
  };
  const rows: { years: string; club: string }[] = [];
  for (let i = 1; i <= 40; i++) {
    const club = field(`clubs${i}`);
    if (club === null) continue;
    rows.push({ years: field(`years${i}`) ?? "", club });
  }
  return rows;
}

export async function pullSpotCheck(): Promise<SpotCheckPage[]> {
  const pages: SpotCheckPage[] = [];
  for (const title of SPOT_CHECK_TITLES) {
    const url =
      "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1" +
      "&prop=revisions|pageprops&rvprop=content&rvslots=main&ppprop=wikibase_item&titles=" +
      encodeURIComponent(title);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "football-puzzle-data-pipeline/0.1 (open-source)" },
      });
      const json = (await res.json()) as {
        query: {
          pages: {
            pageprops?: { wikibase_item?: string };
            revisions?: { slots: { main: { content: string } } }[];
          }[];
        };
      };
      const page = json.query.pages[0];
      const text = page?.revisions?.[0]?.slots.main.content ?? "";
      pages.push({
        title,
        wikidataId: page?.pageprops?.wikibase_item ?? null,
        rows: parseInfoboxClubs(text),
      });
    } catch (e) {
      console.warn(`spot check failed for ${title}: ${(e as Error).message}`);
      pages.push({ title, wikidataId: null, rows: [] });
    }
    console.log(`spot check: ${title} (${pages.at(-1)!.rows.length} rows)`);
  }
  return pages;
}
