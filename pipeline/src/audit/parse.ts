/** Parse a Wikipedia football biography (wikitext) for the audit. Pure functions. */
import { cleanWikitext } from "../wikidata/wikipedia";

export interface InfoboxRow {
  years: string;
  /** Link target of the club, e.g. "AFC Ajax". */
  clubTitle: string | null;
  /** Club as shown, e.g. "Ajax". */
  clubText: string;
  loan: boolean;
}

export interface MonthMention {
  /** Link target of a club mentioned in the same sentence. */
  clubTitle: string;
  month: number;
  year: number;
  verb: "join" | "leave" | "other";
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** First [[target|text]] link target in a string, or null. */
export function firstLinkTarget(s: string): string | null {
  const m = s.match(/\[\[([^|\]#]+)/);
  return m ? m[1]!.trim() : null;
}

function rawField(wikitext: string, name: string): string | null {
  const value = String.raw`((?:\[\[[^\]]*\]\]|\{\{[^}]*\}\}|[^|\n])*)`;
  const m = wikitext.match(new RegExp(String.raw`\|\s*${name}\s*=` + value));
  return m ? m[1]! : null;
}

/** True for an article with a football biography infobox (drops politicians, actors, officials). */
export function isFootballBio(wikitext: string): boolean {
  return /\{\{\s*Infobox football biography/i.test(wikitext);
}

/** Senior club rows (clubsN / yearsN) from the infobox, keeping link targets. */
export function parseSeniorRows(wikitext: string): InfoboxRow[] {
  const rows: InfoboxRow[] = [];
  for (let i = 1; i <= 40; i++) {
    const club = rawField(wikitext, `clubs${i}`);
    if (club === null) continue;
    const text = cleanWikitext(club);
    rows.push({
      years: cleanWikitext(rawField(wikitext, `years${i}`) ?? ""),
      clubTitle: firstLinkTarget(club),
      clubText: text.replace(/^→\s*/, "").replace(/\s*\(loan\)\s*$/i, ""),
      loan: /→|\(loan\)/i.test(club),
    });
  }
  return rows;
}

/**
 * "1999–2001" → [1999, 2001]; "2022–" → [2022, null] (still there); "2012" → [2012, 2012];
 * "2001–02" → [2001, 2002]. Any "?" (unknown year) → null, so it can never prove a link.
 */
export function parseYears(s: string): [number, number | null] | null {
  const t = s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&ndash;|&mdash;|[−—‐-]/g, "–")
    .trim();
  if (t.includes("?")) return null;
  const m = t.match(/^(\d{4})\s*(?:(–)\s*(\d{4}|\d{2})?)?$/);
  if (!m) return null;
  const start = Number(m[1]);
  if (!m[2]) return [start, start];
  if (!m[3]) return [start, null];
  const end = m[3].length === 2 ? Math.floor(start / 100) * 100 + Number(m[3]) : Number(m[3]);
  return end >= start ? [start, end] : null;
}

/** Article body without the infobox, refs, templates and comments. */
export function articleBody(wikitext: string): string {
  const start = wikitext.search(/\n'''/);
  return (start >= 0 ? wikitext.slice(start) : wikitext)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "");
}

/**
 * Month + year mentions in sentences with links (optionally only links to the given
 * club titles). Only the facts are kept (link, month, year, verb), not the text.
 */
export function monthMentions(wikitext: string, clubTitles?: Set<string>): MonthMention[] {
  const out: MonthMention[] = [];
  const monthRe = new RegExp(String.raw`\b(${MONTHS.join("|")})\b(?:\s+\d{1,2},)?\s+(\d{4})`, "g");
  for (const sentence of articleBody(wikitext).split(/(?<=[.!?])\s+|\n+/)) {
    const links = [...sentence.matchAll(/\[\[([^|\]#]+)/g)].map((m) => m[1]!.trim());
    const clubs = clubTitles ? links.filter((l) => clubTitles.has(l)) : links;
    if (!clubs.length) continue;
    const verb = /\b(join|sign|moved? to|transfer|loan|arriv|complet)/i.test(sentence)
      ? "join"
      : /\b(left|leave|depart|released|sold|expired|terminat)/i.test(sentence)
        ? "leave"
        : "other";
    for (const m of sentence.matchAll(monthRe)) {
      for (const clubTitle of new Set(clubs)) {
        out.push({ clubTitle, month: MONTHS.indexOf(m[1]!) + 1, year: Number(m[2]), verb });
      }
    }
  }
  return out;
}
