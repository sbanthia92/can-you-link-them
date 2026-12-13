/**
 * AI date pass, pure parts: clean a player's Wikipedia article to plain text,
 * check that every date the model gives comes with a quote really on the page,
 * and turn checked facts into club rows for the same-squad check.
 */
import { DAY, MONTH } from "../spike/dates";
import type { ClubRow } from "../audit/club-presence";
import type { PackPlayer } from "../audit/club-pairs";

export type FactKind = "joined" | "left" | "loan_start" | "loan_end" | "first_team_debut";

/** One fact as the model returns it. `spell` indexes the player's club list. */
export interface AiFact {
  spell: number;
  kind: FactKind;
  date: string;
  quote: string;
}

/** JSON schema for the model's answer (structured output). */
export const FACTS_SCHEMA = {
  type: "object",
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          spell: { type: "integer" },
          kind: {
            type: "string",
            enum: ["joined", "left", "loan_start", "loan_end", "first_team_debut"],
          },
          date: { type: "string" },
          quote: { type: "string" },
        },
        required: ["spell", "kind", "date", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["facts"],
  additionalProperties: false,
} as const;

/** Remove {{templates}} (innermost first), refs, comments, files and tables. */
export function cleanWikitext(text: string): string {
  let t = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "");
  for (let i = 0; i < 20; i++) {
    const next = t.replace(/\{\{[^{}]*\}\}/g, "");
    if (next === t) break;
    t = next;
  }
  t = t
    .replace(/\{\|[\s\S]*?\|\}/g, "")
    .replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, "")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n");
  // Club career only: stop before sections that are about other things.
  const stop = t.search(
    /^==\s*(International career|Style of play|Personal life|Career statistics|Honours|References)\s*==/im,
  );
  return (stop > 0 ? t.slice(0, stop) : t).trim();
}

const norm = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/** True when the quote (at least 12 characters) is word for word in the text. */
export function quoteOnPage(quote: string, text: string): boolean {
  const q = norm(quote);
  return q.length >= 12 && norm(text).includes(q);
}

/** "2004-10-16" (day) or "2004-10" (month) → a known date; anything else → null. */
export function factDate(s: string): { date: string; precision: number } | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { date: s, precision: DAY };
  if (/^\d{4}-\d{2}$/.test(s)) return { date: `${s}-01`, precision: MONTH };
  return null;
}

/** Facts that pass every check: a real spell, a month or day date in the spell's years, a quote on the page. */
export function checkFacts(
  facts: AiFact[],
  p: PackPlayer,
  text: string,
  nowYear: number,
): AiFact[] {
  return facts.filter((f) => {
    const spell = p.clubs[f.spell];
    const d = factDate(f.date);
    if (!spell || !d) return false;
    const y = Number(d.date.slice(0, 4));
    if (y < spell.from || y > (spell.to ?? nowYear)) return false;
    if ((f.kind === "loan_start" || f.kind === "loan_end") && !spell.loan) return false;
    // The quote must hold the year, so the date is not taken from elsewhere.
    if (!f.quote.includes(String(y))) return false;
    return quoteOnPage(f.quote, text);
  });
}

/** Checked facts as club rows ("club|player" keys) and sure days at clubs. */
export function factsToRows(
  facts: AiFact[],
  p: PackPlayer,
  nowYear: number,
): { rows: [string, ClubRow][]; played: [string, string, string][] } {
  const rows: [string, ClubRow][] = [];
  const played: [string, string, string][] = [];
  const bySpell = new Map<number, AiFact[]>();
  for (const f of facts) bySpell.set(f.spell, [...(bySpell.get(f.spell) ?? []), f]);
  for (const [i, list] of bySpell) {
    const s = p.clubs[i]!;
    for (const f of list) {
      const date = factDate(f.date)!;
      if (f.kind === "first_team_debut") {
        if (date.precision === DAY) played.push([p.id, s.club, date.date]);
        continue;
      }
      const start = f.kind === "joined" || f.kind === "loan_start";
      rows.push([s.club, { player: p.id, dir: start ? "in" : "out", loan: s.loan && start, date }]);
    }
    // A loan with both ends known is a loan away from the one club he was signed to then.
    if (!s.loan) continue;
    const from = list.find((f) => f.kind === "loan_start" || f.kind === "joined");
    const to = list.find((f) => f.kind === "loan_end" || f.kind === "left");
    if (!from || !to) continue;
    const y = Number(f2(from.date));
    const parents = [
      ...new Set(
        p.clubs
          .filter((c) => !c.loan && c.club !== s.club && c.from <= y && y <= (c.to ?? nowYear))
          .map((c) => c.club),
      ),
    ];
    if (parents.length !== 1) continue;
    rows.push([
      parents[0]!,
      {
        player: p.id,
        dir: "out",
        loan: true,
        date: factDate(from.date)!,
        until: factDate(to.date)!,
      },
    ]);
  }
  return { rows, played };
}

const f2 = (d: string) => d.slice(0, 4);
