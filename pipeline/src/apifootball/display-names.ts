/**
 * Clean player names for the game. Wikidata labels sometimes carry odd
 * characters ("Αrda Güler" with a Greek Alpha, so a search for "arda" misses
 * him), hidden spaces, notes in brackets or a number. Fixable ones are cleaned;
 * names that still look wrong use API-Football's first and last name.
 */
import type { AfProfile } from "./names";
import { LOOKALIKE } from "./names";

/** Look-alike letters to Latin, hidden and extra spaces out, "(notes)" and lone numbers dropped. */
export function cleanName(name: string): string {
  return name
    .normalize("NFC")
    .replace(/[\u0370-\u03ff\u0400-\u04ff]/g, (ch) => LOOKALIKE[ch] ?? ch)
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/(^|\s)\d+(?=\s|$)/g, " ")
    .replace(/[\s\u00a0]+/g, " ")
    .trim();
}

/** Non-Latin letters, digits or brackets, or no word starting with a capital. */
export function looksWrong(name: string): boolean {
  const letters = [...name].filter((c) => /\p{L}/u.test(c));
  return (
    !letters.length ||
    letters.some((c) => !/[\p{Script=Latin}\p{Script=Common}]/u.test(c)) ||
    /[0-9()[\]]/.test(name) ||
    !name.split(" ").some((w) => /^\p{Lu}/u.test(w))
  );
}

/** The name to show, and why it changed (null = unchanged). */
export function displayName(
  wikidata: string,
  api: AfProfile | undefined,
): { name: string; why: string | null } {
  const clean = cleanName(wikidata);
  if (!looksWrong(clean))
    return { name: clean, why: clean === wikidata ? null : "cleaned odd characters" };
  const full = api && cleanName(`${api.firstname ?? ""} ${api.lastname ?? ""}`);
  if (full && !looksWrong(full))
    return { name: full, why: "Wikidata name looked wrong: API-Football name" };
  return { name: clean, why: "looks wrong, no better name: check by hand" };
}
