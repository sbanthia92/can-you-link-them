/**
 * Pre-2010 teammates (Dec 17, 2026): for 2005-06 to 2009-10, API-Football has
 * no squad lists, so we read each top 5 club season's English Wikipedia
 * season page. Players named (and linked) in its squad list or squad
 * statistics are teammates for that season. Appearances are not needed.
 * Left out: reserve, youth and academy lists, transfer tables, and any row
 * that says the player was out on loan. Only linked names count, because a
 * link gives the player's Wikidata id; plain text names are skipped.
 *
 * Writes raw/wiki-squads.json (club season -> Wikidata ids, derived) and
 * review/pre-2010-squads.md (what was found and what is still missing).
 * Run: pnpm --filter @cylt/pipeline wiki:squads (about 20 minutes: Wikipedia
 * and Wikidata allow about one request a second).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { TOP5 } from "../apifootball/season";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz, RAW_DIR } from "../wikidata/raw";
import { LEAGUES, clubsOf, dash, findPage, pages, wd, wiki } from "./season-coverage";

/** Saved progress, so a stopped run picks up where it was (pipeline/.cache is not committed). */
const CACHE = ".cache/wiki-squads";
export function cached<T>(name: string): T | null {
  const f = `${CACHE}/${name}`;
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as T) : null;
}
export function save(name: string, data: unknown) {
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(`${CACHE}/${name}`, JSON.stringify(data));
}

/**
 * Wikidata ids for Wikipedia titles, 50 at a time, saved as it goes: Wikidata
 * first (exact titles), then Wikipedia for the rest (follows redirects).
 */
/**
 * Is a redirect safe to follow for a player? Only to the same person under a
 * fuller name ("Lúcio" stays, "Davide Ancelotti" -> "Carlo Ancelotti" does
 * not): every name word of the linked title must be in the target title.
 */
export function sameName(from: string, to: string): boolean {
  const w = (x: string) =>
    x
      .replace(/ \(.*\)$/, "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const target = new Set(w(to));
  return w(from).every((x) => target.has(x));
}

/** Wikidata ids through Wikipedia, following only redirects that pass sameName. */
async function redirectIds(titles: string[], host: string): Promise<Map<string, string>> {
  const r = await wiki(
    {
      action: "query",
      prop: "pageprops",
      ppprop: "wikibase_item",
      redirects: "1",
      titles: titles.join("|"),
    },
    host,
  );
  const step = new Map<string, string>(); // title -> title after normalizing
  for (const x of r.query?.normalized ?? []) step.set(x.from, x.to);
  const redirected = new Map<string, string>();
  for (const x of r.query?.redirects ?? []) redirected.set(x.from, x.to);
  const qid = new Map<string, string>();
  for (const p of r.query?.pages ?? [])
    if (p.pageprops?.wikibase_item) qid.set(p.title, p.pageprops.wikibase_item);
  const out = new Map<string, string>();
  for (const t of titles) {
    const n = step.get(t) ?? t;
    const to = redirected.get(n);
    if (to && !sameName(n, to)) continue;
    const q = qid.get(to ?? n);
    if (q) out.set(t, q);
  }
  return out;
}

export async function lookupIds(titles: string[], lang = "en"): Promise<Map<string, string>> {
  const site = `${lang}wiki`;
  const host = `${lang}.wikipedia.org`;
  const pre = lang === "en" ? "" : `${lang}-`;
  const ids = new Map(Object.entries(cached<Record<string, string>>(`${pre}ids.json`) ?? {}));
  const tried = new Set(cached<string[]>(`${pre}tried.json`) ?? []);
  const keep = () => {
    save(`${pre}ids.json`, Object.fromEntries(ids));
    save(`${pre}tried.json`, [...tried]);
  };
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  let todo = titles.filter((t) => !ids.has(t) && !tried.has(`wd:${t}`));
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    const r = await wd({
      action: "wbgetentities",
      sites: site,
      titles: part.map(cap).join("|"),
      props: "sitelinks",
      sitefilter: site,
    });
    const byTitle = new Map<string, string>();
    for (const [id, e] of Object.entries<{ sitelinks?: Record<string, { title: string }> }>(
      r.entities ?? {},
    ))
      if (/^Q\d+$/.test(id) && e.sitelinks?.[site]) byTitle.set(e.sitelinks[site].title, id);
    for (const t of part) {
      const q = byTitle.get(cap(t));
      if (q) ids.set(t, q);
      tried.add(`wd:${t}`);
    }
    keep();
    console.log(`Wikidata ids ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
  todo = titles.filter((t) => !ids.has(t) && !tried.has(`wp:${t}`));
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    for (const [t, q] of await redirectIds(part, host)) ids.set(t, q);
    for (const t of part) tried.add(`wp:${t}`);
    keep();
    console.log(`Wikipedia redirects ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
  return ids;
}

/** Seasons read from Wikipedia (start years). 2010-11 on comes from API-Football. */
export const WIKI_SEASONS = [2005, 2006, 2007, 2008, 2009];
/** Fewer linked players than this and the page has no real squad list. */
export const MIN_PLAYERS = 15;

/** Which sections of a season page list the squad, in one Wikipedia language. */
export interface SectionRules {
  /** Sections that hold the club's own squad that season. */
  squad: RegExp;
  /** Sections that never count, even under a squad heading. */
  skip: RegExp;
  /** A row about a player away on loan is left out ("on loan from" stays: that player is in the squad). */
  loan: RegExp;
}

const SQUAD_HEAD = /squad|player|statistic|appearance|team/i;
const SKIP_HEAD =
  /reserve|youth|academy|\bII\b|amateur|under-?\d|\bu\d\d\b|\bb team|second team|loan|transfer|staff|coach|management|kit|sponsor|fixture|result|match|friendl|pre-season|goalscor|scorers|assist|disciplin|card|clean sheet|award|of the (?:season|year|month)|captain|international|summary/i;
/** A row about a player away on loan (or leaving on loan) is left out. "On loan from" stays: that player is in the squad. */
const LOAN_ROW = /\bon loan (?:to|at|with)\b|\bloan(?:ed)?\s+(?:out|to)\b|\bout on loan\b/i;

/** A sentence in a table cell or caption ("Before Pato joined, Ancelotti chose to play..."). */
export function isProse(row: string): boolean {
  let plain = row.replace(/<ref[\s\S]*?(?:<\/ref>|\/>)/gi, " ");
  for (let before = ""; before !== plain;) {
    before = plain;
    plain = plain.replace(/\{\{[^{}]*\}\}/g, " "); // templates, innermost first
  }
  plain = plain.replace(/\[\[[^\]]*\]\]/g, " ").replace(/\b\w+\s*=\s*"[^"]*"/g, " ");
  return (plain.match(/\p{L}{2,}/gu) ?? []).length > 12;
}

/** Link text that names a club or school, even when the link goes to a person. */
const CLUB_TEXT =
  /\b(?:f\.?c\.?|club|fotbal|football|calcio|academy|school|scuola|escuela|[ée]cole|acad[ée]mie|sport)\b/i;
/** A position heading row inside a squad table ("Goalkeepers", "Défenseurs"). */
const POSITION_ROW =
  /goalkeeper|defender|midfielder|forward|striker|attacker|gardien|d[ée]fenseur|milieu|attaquant|portier|torh[üu]ter|abwehr|mittelfeld|sturm|portieri|difensori|centrocampisti|attaccanti|porteros|defensas|centrocampistas|delanteros/i;

/**
 * Italian Wikipedia ("Rosa", "Statistiche dei giocatori"). Skipped: youth
 * teams (giovanili, primavera), transfers (calciomercato), staff
 * (organigramma), results. Players "in prestito a" (loaned out) are left out.
 */
export const IT_RULES: SectionRules = {
  squad: /rosa|giocator|calciator/i,
  skip: /giovanil|primavera|calciomercato|sessione|operazioni|organigramma|staff|dirigen|allenator|risultat|girone|turni|fase|divise|sponsor|andamento|statistiche di squadra|marcator|cannonier|note|premi/i,
  loan: /in prestito (?:a|al|alla|allo|ai|agli)\b|ceduto in prestito|girato in prestito/i,
};

/**
 * Catalan Wikipedia ("Plantilla", "Jugadors"). Skipped: loans out (cedits),
 * staff (equip/cos tècnic), signings and departures, scorers, links.
 */
export const CA_RULES: SectionRules = {
  squad: /plantilla|jugador/i,
  skip: /cedit|t[eè]cnic|entrenador|fitxatge|baixes|altes|golejador|resultat|classificaci|enlla[cç]|refer[eè]nci|filial|juvenil/i,
  loan: /cedit (?:a|al|a la|als)\b/i,
};

/** Coaches and staff, in squad tables or templates ({{Fb cs staff}}, {{Feff staff}}, "entraineur="). */
const STAFF_ROW =
  /staff|coach|manager|entra[iî]neur|adjoint|kin[ée]|m[ée]decin|physio|pr[ée]parateur|pr[ée]sident|director|directeur|allenatore|trainer|entrenador/i;

/** English Wikipedia. */
export const EN_RULES: SectionRules = { squad: SQUAD_HEAD, skip: SKIP_HEAD, loan: LOAN_ROW };

/**
 * French Wikipedia ("Effectif professionnel", "Groupe professionnel",
 * "Joueurs", "Statistiques", "Départs en cours de saison"). Skipped: transfers
 * (mercato, arrivées), loans (prêts), reserve and youth teams, staff, matches.
 */
export const FR_RULES: SectionRules = {
  squad: /effectif|joueur|groupe|[ée]quipe|statistique|apparition|d[ée]parts? en cours/i,
  skip: /r[ée]serve|jeune|formation|espoir|\bB\b|\bII\b|amateur|cfa|pr[êe]t|transfert|mercato|arriv[ée]e|staff|^encadrement(?: technique)?$|dirigeant|entra[iî]neur|capitanat|capitaine|maillot|[ée]quipementier|sponsor|match|r[ée]sultat|calendrier|buteur|passeur|carton|disciplin|affluence|budget|stade|boutique|centre|tenue|r[ée]compense|tro?ph[ée]e|structure/i,
  loan: /pr[êe]t[ée]e? (?:[àa]|au|aux)\b|en pr[êe]t (?:[àa]|au|aux)\b/i,
};
const NOT_PERSON =
  /^(file|image|fichier|category|cat[ée]gorie|wikipedia|template|mod[eè]le|help|portal|wp):|f\.c\.|\bfc\b|\bfootball\b|\bleague\b|\bcup\b|\bseason\b|\bnational\b|stadium|association|^captain|^goalkeeper|^defender|^midfielder|^forward|^striker|kingdom|republic|^list of|\bcity\b$|united$/i;

/** Rows of a section: one line, or one whole {{...}} template over several lines. */
function rows(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (const line of text.split("\n")) {
    cur = cur ? `${cur}\n${line}` : line;
    depth += (line.match(/\{\{/g) ?? []).length - (line.match(/\}\}/g) ?? []).length;
    if (depth <= 0) {
      out.push(cur);
      cur = "";
      depth = 0;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Linked person titles in one row; footnotes (<ref>...</ref>) and flags are ignored. */
function linksIn(row: string): string[] {
  const clean = row
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/\{\{\s*(?:efn|refn|note|sfn)[^{}]*\}\}/gi, "");
  // "other=to [[Aston Villa F.C.|Aston Villa]]" names a club, not a teammate
  const noOther = clean.replace(/\|\s*other\s*=[^|}]*/gi, "");
  const out: string[] = [];
  // {{sortname|First|Last|Target|sort key}} links "First Last" (or Target) unless nolink is set
  for (const m of noOther.matchAll(/\{\{\s*sortname\s*\|([^{}]*)\}\}/gi)) {
    const parts = m[1]!.split("|").map((x) => x.trim());
    if (parts.some((x) => /^nolink\s*=/i.test(x) && !/=\s*$/.test(x))) continue;
    const pos = parts.filter((x) => !/^[a-z]+\s*=/i.test(x));
    const [first = "", last = "", target = ""] = pos;
    const t = (target || `${first} ${last}`).trim().replace(/_/g, " ");
    if (t && (first || last) && !NOT_PERSON.test(t)) out.push(t);
  }
  // French {{Feff joueur|prénom=…|nom=…|complet=Title}}: links "prénom nom" (or complet) unless nolink
  for (const m of noOther.matchAll(/\{\{\s*Feff joueur([\s\S]*?)\}\}\s*$/gim)) {
    const field = (k: string) =>
      new RegExp(`\\|\\s*${k}\\s*=\\s*([^|}]*)`, "i").exec(m[1]!)?.[1]?.trim() ?? "";
    if (/^(oui|1|yes)$/i.test(field("nolink"))) continue;
    const t = field("complet") || `${field("prénom")} ${field("nom")}`.trim();
    if (t && field("nom") && !NOT_PERSON.test(t)) out.push(t.replace(/_/g, " "));
  }
  for (const m of noOther.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)) {
    const t = m[1]!.trim().replace(/_/g, " ");
    // [[Gheorghe Popescu (footballer, born 1967)|Școala de Fotbal Gheorghe Popescu]] is a club
    if (m[2] && CLUB_TEXT.test(m[2])) continue;
    if (t && !NOT_PERSON.test(t)) out.push(t);
  }
  return out;
}

/**
 * Linked players in the page's squad sections (first team, left during the
 * season, squad statistics), as Wikipedia titles, first seen first.
 */
export function squadPlayers(wikitext: string, rules: SectionRules = EN_RULES): string[] {
  const seen = new Set<string>();
  let inSquad = 0; // heading level of the squad section we are inside, 0 = none
  let skipFrom = 0; // heading level of a skipped subsection, 0 = none
  for (const sec of wikitext.split(/\n(?==)/)) {
    const line = sec.split("\n", 1)[0] ?? "";
    const level = /^(=+)/.exec(line)?.[1]!.length ?? 0;
    if (!level) continue; // lead section
    const head = line.replace(/=/g, "").trim();
    if (inSquad && level <= inSquad) inSquad = 0;
    if (skipFrom && level <= skipFrom) skipFrom = 0;
    if (rules.skip.test(head)) {
      if (!skipFrom) skipFrom = level;
      continue;
    }
    if (!inSquad && rules.squad.test(head)) inSquad = level;
    if (!inSquad || skipFrom) continue;
    let staff = false; // inside the staff part of a squad table (after a "Coach" row)
    for (const row of rows(sec.slice(line.length))) {
      if (/^\s*\|\}/.test(row) || (POSITION_ROW.test(row) && !STAFF_ROW.test(row))) staff = false;
      // only table rows and templates: prose ("led by Deschamps and his assistant...") and staff rows never count
      if (!/^\s*[|{!*#]/.test(row) || isProse(row)) continue;
      if (STAFF_ROW.test(row)) {
        if (!linksIn(row).length) staff = true; // a heading row: the rows after it are staff
        continue;
      }
      if (staff) continue;
      if (rules.loan.test(row)) continue;
      for (const t of linksIn(row)) seen.add(t);
    }
  }
  return [...seen];
}

/** Words that name a club ("Manchester United F.C." -> manchester, united). */
export function clubWords(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\b(fc|cf|afc|ac|as|ss|ssc|sc|ud|cd|rcd|rc|de|calcio|football)\b/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w));
}

/** Wikipedia club titles whose game name the words can't find. */
const CLUB_NAME: Record<string, string> = {
  // not Gençlerbirliği: OFTAŞ was another club, renamed Hacettepe in 2008
  "Gençlerbirliği OFTAŞ": "Hacettepe",
  "İstanbul Büyükşehir Belediyespor": "Başakşehir",
  Karabükspor: "Kardemir Karabukspor",
  "Sporting Braga": "SC Braga",
  "Vitória Guimarães": "Vitória SC",
  "Wolverhampton Wanderers F.C.": "Wolves",
  "Queens Park Rangers F.C.": "QPR",
  "Sheffield United F.C.": "Sheffield Utd",
  "West Bromwich Albion F.C.": "West Brom",
  "FC Bayern Munich": "Bayern München",
  "Inter Milan": "Inter",
  "Athletic Bilbao": "Athletic Club",
  "ES Troyes AC": "Estac Troyes",
  "Stade Rennais FC": "Rennes",
  "A.C. ChievoVerona": "Chievo",
  "AC ChievoVerona": "Chievo",
  "A.C.N. Siena 1904": "Robur Siena",
  "AC Siena": "Robur Siena",
  "Siena FC": "Robur Siena",
  "AS Reggina 1914": "Reggina",
  "Ascoli Calcio 1898 FC": "Ascoli",
  "ACR Messina": "Messina",
  "Treviso FBC": "Treviso",
  "Grenoble Foot 38": "Grenoble",
  "Xerez CD": "Xerez",
  "Olympique Lyonnais": "Lyon",
  "Olympique de Marseille": "Marseille",
  "Stade Brestois 29": "Stade Brestois 29",
};

/**
 * The club's name as the game shows it: the API-Football name already in the
 * game when one matches (all its words are in the Wikipedia title, most words
 * wins, a tie means no match), else the Wikipedia title without "F.C." etc.
 */
export function clubLabel(wikiTitle: string, known: string[]): string {
  const title = wikiTitle.replace(/ \(.*\)$/, "");
  if (CLUB_NAME[title]) return CLUB_NAME[title];
  const have = new Set(clubWords(title));
  let best = "";
  let bestN = 0;
  let tie = false;
  for (const k of known) {
    const kw = clubWords(k);
    if (!kw.length || !kw.every((w) => have.has(w))) continue;
    if (kw.length > bestN) [best, bestN, tie] = [k, kw.length, false];
    else if (kw.length === bestN) tie = true;
  }
  if (best && !tie) return best;
  return title
    .replace(
      /\b(A\.?F\.?C\.?|F\.?C\.?|C\.?F\.?|S\.?S\.?C\.?|A\.?C\.?|S\.?S\.?|U\.?S\.?)(?=\s|$)/g,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Club words too common to tell two clubs apart ("Real", "Saint", "Deportivo"). */
const GENERIC = new Set([
  "real",
  "saint",
  "united",
  "city",
  "athletic",
  "atletico",
  "sporting",
  "racing",
  "olympique",
  "stade",
  "club",
  "union",
  "deportivo",
  "borussia",
  "eintracht",
  "inter",
  "sport",
  "town",
  "rovers",
  "wanderers",
  "albion",
  "county",
  "hotspur",
  "hellas",
  "virtus",
]);

/**
 * Is a season page found by search (e.g. "2005–06 US Città di Palermo season"
 * for today's "Palermo FC") about the same club? They must share a word that
 * names the club, not a common one, and it must not be a women's or B team.
 */
export function sameClub(wikiClub: string, pageTitle: string): boolean {
  if (/\(women|\bwomen\b|\bfemenino\b|\bfeminine\b|\bB\b|\bII\b|reserve|youth/i.test(pageTitle))
    return false;
  const club = pageTitle.replace(/^\d{4}–\d\d\s+/, "").replace(/\s+season$/i, "");
  const mine = new Set(clubWords(wikiClub.replace(/ \(.*\)$/, "")).filter((w) => !GENERIC.has(w)));
  return clubWords(club).some((w) => !GENERIC.has(w) && mine.has(w));
}

export interface WikiSquad {
  league: string;
  season: number;
  /** English Wikipedia title of the club. */
  wikiClub: string;
  /** Season page, or null when there is none. */
  page: string | null;
  /** Wikidata ids of linked players in our player list. */
  players: string[];
  /** Linked names on the list that are not in our player list (born before 1955, few languages, or not a player). */
  unmatched: number;
}

export interface WikiSquadsFile {
  meta: { built: string; rule: string; source: string };
  squads: WikiSquad[];
}

/** A club season counts when its page lists at least MIN_PLAYERS of our players. */
export const usable = (s: WikiSquad) => s.players.length >= MIN_PLAYERS;

/** The report: per league, then every club season that is still missing and why. */
export function reportMarkdown(file: WikiSquadsFile): string {
  const why = (s: WikiSquad) =>
    !s.page
      ? "No season page"
      : `Season page lists only ${s.players.length} of our players (needs ${MIN_PLAYERS})`;
  const all = file.squads;
  const lines = [
    "# Pre-2010 club seasons from Wikipedia squad lists (2005-06 to 2009-10)",
    "",
    `Built ${file.meta.built}. Rule: ${file.meta.rule}`,
    "",
    `Club seasons: ${all.length}; with a usable squad list: ${all.filter(usable).length}; missing: ${all.filter((s) => !usable(s)).length}.`,
    "",
    "| League | Club seasons | Usable | Missing |",
    "|---|---|---|---|",
    ...Object.values(TOP5).map((l) => {
      const r = all.filter((s) => s.league === l);
      return `| ${l} | ${r.length} | ${r.filter(usable).length} | ${r.filter((s) => !usable(s)).length} |`;
    }),
  ];
  for (const l of Object.values(TOP5)) {
    const miss = all.filter((s) => s.league === l && !usable(s));
    lines.push("", `## Missing: ${l} (${miss.length})`, "");
    if (!miss.length) lines.push("None.");
    else
      lines.push(
        "| Season | Club | Why |",
        "|---|---|---|",
        ...miss.map((s) => `| ${dash(s.season)} | ${s.wikiClub} | ${why(s)} |`),
      );
  }
  return lines.join("\n") + "\n";
}

/** Top-flight clubs missing from Wikidata's list of that season's teams ("league|season"). */
export const MISSING_CLUBS: Record<string, string[]> = {
  "La Liga|2009": ["Villarreal CF"],
};

async function main() {
  const ours = new Set(loadGz<RawPlayer[]>("players.json.gz").map((p) => p.id));
  const found: (Omit<WikiSquad, "players" | "unmatched"> & { titles: string[] })[] = [];
  for (const league of Object.values(TOP5))
    for (const s of WIKI_SEASONS) {
      // page texts are saved, so a change to the reader needs no new download
      const name = `pages-${league}-${s}.json`;
      let saved = cached<{ clubs: string[]; want: string[]; text: Record<string, string> }>(name);
      if (!saved) {
        const clubs = await clubsOf(`${dash(s)} ${LEAGUES[league]}`);
        const want = clubs.map((c) => `${dash(s)} ${c.title.replace(/ \(.*\)$/, "")} season`);
        const text = Object.fromEntries(await pages(want));
        saved = { clubs: clubs.map((c) => c.title), want, text };
        save(name, saved);
        console.log(
          `${league} ${dash(s)}: ${clubs.length} clubs, ${Object.keys(text).length} pages`,
        );
      }
      // clubs Wikidata leaves out of that season's list
      for (const club of MISSING_CLUBS[`${league}|${s}`] ?? []) {
        if (saved.clubs.includes(club)) continue;
        const t = `${dash(s)} ${club} season`;
        saved.clubs.push(club);
        saved.want.push(t);
        const got = (await pages([t])).get(t);
        if (got) saved.text[t] = got;
        save(name, saved);
      }
      const { want, text } = saved;
      // no page under today's club name: search for one under an older name ("Parma FC")
      const altName = `alt-${league}-${s}.json`;
      const alt = cached<Record<string, { title: string; text: string } | null>>(altName) ?? {};
      for (const [k, club] of saved.clubs.entries()) {
        if (text[want[k]!] || club in alt) continue;
        const title = await findPage(club.replace(/ \(.*\)$/, ""), s);
        const t = title && sameClub(club, title) ? (await pages([title])).get(title) : undefined;
        alt[club] = t ? { title: title!, text: t } : null;
        save(altName, alt);
        if (t) console.log(`${club} ${dash(s)}: found ${title}`);
      }
      saved.clubs.forEach((club, k) => {
        const page = text[want[k]!] ? want[k]! : (alt[club]?.title ?? null);
        const t = text[want[k]!] ?? alt[club]?.text;
        found.push({
          league,
          season: s,
          wikiClub: club,
          page,
          titles: t ? squadPlayers(t) : [],
        });
      });
    }
  const titles = [...new Set(found.flatMap((f) => f.titles))];
  console.log(`${titles.length} linked names; looking up Wikidata ids`);
  const ids = await lookupIds(titles);
  const squads: WikiSquad[] = found.map(({ titles: ts, ...f }) => {
    const players = [
      ...new Set(ts.map((t) => ids.get(t)).filter((q): q is string => !!q && ours.has(q))),
    ];
    return { ...f, players, unmatched: ts.length - players.length };
  });
  const file: WikiSquadsFile = {
    meta: {
      built: new Date().toISOString().slice(0, 10),
      rule: "Before 2010-11: named in the club's squad list on its English Wikipedia season page (top 5 leagues, 2005-06 to 2009-10). Out-on-loan rows, reserves and youth teams are left out.",
      source:
        "English Wikipedia season pages (CC BY-SA) and Wikidata (CC0); only player ids are kept.",
    },
    squads,
  };
  writeFileSync(new URL("wiki-squads.json", RAW_DIR), JSON.stringify(file) + "\n");
  mkdirSync("review", { recursive: true });
  const { loadWikiSquads } = await import("./merge"); // with local-language gaps, if any
  const md = reportMarkdown(loadWikiSquads() ?? file);
  writeFileSync("review/pre-2010-squads.md", md);
  console.log(md.split("\n").slice(0, 14).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
