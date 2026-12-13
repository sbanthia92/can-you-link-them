/**
 * Season-page transfer check. Club season articles on Wikipedia list transfers in
 * and out with dates. For pairs that only share one calendar year at a club, those
 * dates can prove the overlap, rule it out, or leave it unproven. Pure functions.
 */
import type { Span } from "../spike/dates";
import { DAY, MONTH, overlap } from "../spike/dates";
import type { KnownDate, TouchPair, WikiStint } from "./pairs";
import { stintSpan } from "./pairs";

export type Direction = "in" | "out";

/** One transfer row from a season page: only facts, no article text. */
export interface TransferRow {
  dir: Direction;
  loan: boolean;
  /** Link targets in the row, in order (the player is normally first). */
  links: string[];
  date: KnownDate | null;
  /** For loans: the day the loan ended, when the row gives it. */
  until?: KnownDate;
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** Season article titles that can hold transfers made in this calendar year. */
export function seasonTitles(clubTitle: string, year: number): string[] {
  const span = (y: number) => {
    const next = y + 1;
    const tail = Math.floor(next / 100) === Math.floor(y / 100) ? String(next).slice(2) : next;
    return `${y}–${tail} ${clubTitle} season`;
  };
  return [span(year - 1), span(year), `${year} ${clubTitle} season`];
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const month = (s: string) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3)));

/** First date in a table cell or row: day-exact if it has a day, else month. */
export function parseDate(text: string): KnownDate | null {
  // {{dts|2008|7|1}}, {{Start date|2008|07|01}}, {{dts|2008|July|1}}
  const t = text.match(
    /\{\{\s*(?:dts|start date|date)\s*\|\s*(\d{4})\s*\|\s*([^|}]+?)\s*(?:\|\s*(\d{1,2})\s*)?[|}]/i,
  );
  if (t) {
    const y = Number(t[1]);
    const m = /^\d+$/.test(t[2]!) ? Number(t[2]) : month(t[2]!) + 1;
    if (m >= 1 && m <= 12) {
      return t[3]
        ? { date: iso(y, m, Number(t[3])), precision: DAY }
        : { date: iso(y, m, 1), precision: MONTH };
    }
  }
  const names = String.raw`(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?`;
  // 1 July 2008
  const dmy = text.match(new RegExp(String.raw`\b(\d{1,2})\s+${names}\s+(\d{4})\b`, "i"));
  if (dmy) return { date: iso(Number(dmy[3]), month(dmy[2]!) + 1, Number(dmy[1])), precision: DAY };
  // July 1, 2008
  const mdy = text.match(new RegExp(String.raw`\b${names}\s+(\d{1,2}),?\s+(\d{4})\b`, "i"));
  if (mdy) return { date: iso(Number(mdy[3]), month(mdy[1]!) + 1, Number(mdy[2])), precision: DAY };
  // 2008-07-01
  const ymd = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (ymd) return { date: iso(Number(ymd[1]), Number(ymd[2]), Number(ymd[3])), precision: DAY };
  // July 2008
  const my = text.match(new RegExp(String.raw`\b${names}\s+(\d{4})\b`, "i"));
  if (my) return { date: iso(Number(my[2]), month(my[1]!) + 1, 1), precision: MONTH };
  return null;
}

/** Link targets in order, including {{sortname|First|Last|Target}} players. */
export function rowLinks(text: string): string[] {
  const out: string[] = [];
  const re =
    /\[\[([^|\]#]+)[^\]]*\]\]|\{\{\s*sortname\s*\|([^|}]*)\|([^|}]*)(?:\|([^|}=]*))?([^}]*)\}\}/gi;
  for (const m of text.matchAll(re)) {
    if (m[1]) {
      const t = m[1].trim();
      if (!/^(file|image|category):/i.test(t)) out.push(t);
    } else if (!/nolink\s*=\s*\w/i.test(m[0])) {
      out.push((m[4]?.trim() || `${m[2]!.trim()} ${m[3]!.trim()}`).trim());
    }
  }
  return out;
}

/** Direction (and loan) from a heading or table caption, or null if it says neither. */
export function headingDirection(text: string): { dir: Direction; loan: boolean } | null {
  const t = text.toLowerCase();
  const loan = /loan/.test(t);
  if (/\b(out|outgoing|departures?|released|sold|left)\b/.test(t)) return { dir: "out", loan };
  if (/\b(in|incoming|arrivals?|signings?|acquired)\b/.test(t)) return { dir: "in", loan };
  return null;
}

function stripNoise(wikitext: string): string {
  return wikitext
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{\s*(?:efn|refn|sfn|cite)[^{}]*\}\}/gi, "");
}

/**
 * Transfer rows from a season article. Direction comes from the nearest heading
 * or table caption inside a "Transfers" or "Loans" section; a date cell with
 * rowspan carries over to the rows it spans.
 */
export function parseTransfers(wikitext: string, seasonEndYear?: number): TransferRow[] {
  const rows: TransferRow[] = [];
  const TOPIC = /transfer|loan|signing|arrival|departure|player movement/i;
  let stack: { level: number; title: string }[] = [];
  let inTransfers = false;
  let dir = null as { dir: Direction; loan: boolean } | null;
  let inTable = false;
  let cells: string[] = [];
  let carry: { date: KnownDate; rows: number } | null = null;

  const fromStack = () => {
    const i = stack.findIndex((h) => TOPIC.test(h.title));
    inTransfers = i >= 0;
    dir = null;
    if (!inTransfers) return;
    const loan = stack.slice(i).some((h) => /loan/i.test(h.title));
    let d: Direction | null = null;
    for (const h of stack.slice(i)) {
      d = headingDirection(h.title.replace(/transfers?/i, ""))?.dir ?? d;
    }
    if (d) dir = { dir: d, loan };
  };

  const flush = () => {
    const text = cells.join("\n");
    cells = [];
    if (!dir || !inTransfers) return;
    const links = rowLinks(text);
    if (!links.length) return;
    let date = parseDate(text);
    if (date) {
      const span = text.match(/rowspan\s*=\s*"?(\d+)/i);
      carry = span ? { date, rows: Number(span[1]) - 1 } : null;
    } else if (carry && carry.rows > 0) {
      date = carry.date;
      carry.rows--;
    }
    const row: TransferRow = { dir: dir.dir, loan: dir.loan, links, date };
    if (dir.loan) {
      const until = loanEnd(text, seasonEndYear);
      if (until) row.until = until;
    }
    rows.push(row);
  };

  for (const line of stripNoise(wikitext).split("\n")) {
    const h = line.match(/^(=+)\s*(.*?)\s*\1\s*$/);
    if (h) {
      if (inTable) flush();
      inTable = false;
      const level = h[1]!.length;
      stack = [...stack.filter((x) => x.level < level), { level, title: h[2]! }];
      fromStack();
      continue;
    }
    if (!inTransfers) continue;
    if (/^\{\|/.test(line)) {
      inTable = true;
      cells = [];
      carry = null;
      continue;
    }
    if (!inTable) {
      // Bold or ;definition lines work as subheadings in some articles.
      const sub = line.match(/^(?:;\s*|'''\s*)(.+?)(?:'''|$)/);
      const d = sub ? headingDirection(sub[1]!.replace(/transfers?/i, "")) : null;
      if (d) dir = { dir: d.dir, loan: d.loan || (dir?.loan ?? false) };
      continue;
    }
    if (/^\|\}/.test(line)) {
      flush();
      inTable = false;
      continue;
    }
    if (/^\|\+/.test(line)) {
      const cap = headingDirection(line.slice(2).replace(/transfers?/i, ""));
      if (cap) dir = { dir: cap.dir, loan: cap.loan || (dir?.loan ?? false) };
      continue;
    }
    if (/^\|-/.test(line)) {
      flush();
      continue;
    }
    if (/^!/.test(line)) continue; // header cells
    cells.push(line);
  }
  return rows;
}

/** Dated transfers for one player at one club, keyed by direction. */
export interface PlayerTransfers {
  in: KnownDate[];
  out: KnownDate[];
}

export type CheckResult = "proven" | "none" | "unproven";

const yearOf = (d: KnownDate) => Number(d.date.slice(0, 4));
const sortDates = (ds: KnownDate[]) => [...ds].sort((x, y) => x.date.localeCompare(y.date));

/**
 * Two readings of one stint inside the touching year: `strict` keeps only what
 * the dates guarantee (latest arrival, earliest departure); `loose` takes the
 * widest (earliest arrival, latest departure). Proven needs a certain overlap
 * on the strict reading; none needs no overlap on the loose reading.
 */
function readings(s: WikiStint, year: number, t: PlayerTransfers | undefined, nowYear: number) {
  const ins = sortDates((t?.in ?? []).filter((d) => yearOf(d) === year));
  const outs = sortDates((t?.out ?? []).filter((d) => yearOf(d) === year));
  const useStart = s.startYear === year && ins.length > 0;
  const useEnd = s.endYear === year && outs.length > 0;
  return {
    strict: stintSpan(s, nowYear, useStart ? ins.at(-1) : undefined, useEnd ? outs[0] : undefined),
    loose: stintSpan(s, nowYear, useStart ? ins[0] : undefined, useEnd ? outs.at(-1) : undefined),
  };
}

/**
 * Decide one touching stint pair from season-page transfers.
 * `onLoanAway` says a player had a loan elsewhere in that year (from his own
 * infobox); then his presence is not continuous and the pair cannot be proven.
 */
export function checkTouch(
  pair: TouchPair,
  transfers: { a?: PlayerTransfers; b?: PlayerTransfers },
  nowYear: number,
  onLoanAway: { a: boolean; b: boolean } = { a: false, b: false },
): CheckResult {
  const ra = readings(pair.a, pair.year, transfers.a, nowYear);
  const rb = readings(pair.b, pair.year, transfers.b, nowYear);
  if (overlap(ra.loose, rb.loose) === "none") return "none";
  if (onLoanAway.a || onLoanAway.b) return "unproven";
  return isCertain(ra.strict, rb.strict) ? "proven" : "unproven";
}

function isCertain(a: Span, b: Span): boolean {
  return overlap(a, b) === "certain";
}

/** Best result over all touching stint pairs of one player pair. */
export function bestResult(results: CheckResult[]): CheckResult {
  if (results.includes("proven")) return "proven";
  if (results.length && results.every((r) => r === "none")) return "none";
  return "unproven";
}

/** Table cells of one row (cells split on "||"; any "attr |" prefix dropped). */
function rowCells(text: string): string[] {
  return text
    .split(/\n|\|\|/)
    .map((c) => c.replace(/^\s*\|/, ""))
    .map((c) => (/^[^[{|]*=[^[{|]*\|(?!\|)/.test(c) ? c.slice(c.indexOf("|") + 1) : c))
    .map((c) => c.trim())
    .filter(Boolean);
}

/**
 * End day of a loan row. Only a row with two day-exact date cells (start, then
 * end) or a day-exact start plus "end of season" counts; anything else, such as a
 * row whose start date is carried by rowspan, gives nothing.
 */
export function loanEnd(text: string, seasonEndYear?: number): KnownDate | undefined {
  const cells = rowCells(text);
  const dates = cells.map((c) => parseDate(c)).filter((d): d is KnownDate => d !== null);
  if (dates.length >= 2 && dates.every((d) => d.precision === DAY)) {
    const [start, end] = [dates[0]!, dates.at(-1)!];
    return end.date > start.date ? end : undefined;
  }
  if (
    dates.length === 1 &&
    dates[0]!.precision === DAY &&
    seasonEndYear &&
    cells.some((c) => /end of (the )?season/i.test(c))
  ) {
    return { date: `${seasonEndYear}-06-30`, precision: DAY };
  }
  return undefined;
}

/**
 * Days of every match listed in football box templates on a season page
 * (friendlies too: they only make the season window wider). ISO dates, sorted.
 */
export function matchDays(wikitext: string): string[] {
  const out = new Set<string>();
  let inBox = false;
  for (const line of stripNoise(wikitext).split("\n")) {
    if (/\{\{\s*foot(?:ball)?\s*box/i.test(line)) inBox = true;
    if (!inBox) continue;
    const m = line.match(/\|\s*date\s*=\s*(.+)/i);
    if (m) {
      const d = parseDate(m[1]!);
      if (d?.precision === DAY) out.add(d.date);
      inBox = false;
    }
  }
  return [...out].sort();
}
