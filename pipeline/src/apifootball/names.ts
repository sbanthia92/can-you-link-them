/**
 * Matching our players to API-Football profiles: plain-letter names, and
 * picking one profile by birth date and name.
 */

/** A player profile as API-Football returns it (only the fields we use). */
export interface AfProfile {
  id: number;
  name: string;
  firstname: string | null;
  lastname: string | null;
  birth: string | null;
}

/** Greek and Cyrillic letters that look Latin (data sometimes has "Αrda" with a Greek Alpha). */
export const LOOKALIKE: Record<string, string> = {
  Α: "A",
  Β: "B",
  Ε: "E",
  Ζ: "Z",
  Η: "H",
  Ι: "I",
  Κ: "K",
  Μ: "M",
  Ν: "N",
  Ο: "O",
  Ρ: "P",
  Τ: "T",
  Υ: "Y",
  Χ: "X",
  ο: "o",
  ν: "v",
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
};

export function normName(s: string): string {
  return (
    s
      .replace(/[\u0370-\u03ff\u0400-\u04ff]/g, (ch) => LOOKALIKE[ch] ?? ch)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ø/gi, "o")
      .replace(/æ/gi, "ae")
      .replace(/ß/g, "ss")
      .replace(/ł/gi, "l")
      .replace(/[đð]/gi, "d")
      .replace(/þ/gi, "th")
      .replace(/ı/g, "i")
      .toLowerCase()
      // spelling variants: Dutch "ij" = "y" (Kuijt, Kuyt); German "oe/ue/ae" = "o/u/a" (Hoewedes)
      .replace(/ij/g, "y")
      .replace(/([oua])e/g, "$1")
      // "M'Bia" = "Mbia", "N'Golo" = "Ngolo"
      .replace(/['’`]/g, "")
      .replace(/[^a-z ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * Pick the API-Football profile for our player. The birth date must match
 * exactly; if several do, a name word must also match. Returns null if not
 * exactly one profile fits.
 */
export function pickProfile(
  candidates: AfProfile[],
  player: { name: string; birth: string },
): AfProfile | null {
  const birth = player.birth.slice(0, 10);
  const sameBirth = uniqueById(candidates.filter((c) => c.birth?.slice(0, 10) === birth));
  if (sameBirth.length === 0) return sameYearFullName(candidates, player);
  if (sameBirth.length === 1) return sameBirth[0] ?? null;
  // tie: the one whose names share the most words with ours (first name counts double)
  const ours = normName(player.name)
    .split(" ")
    .filter((w) => w.length >= 2);
  const first = ours[0];
  const score = (c: AfProfile) => {
    const theirs = new Set(
      normName([c.name, c.firstname, c.lastname].filter(Boolean).join(" ")).split(" "),
    );
    let n = 0;
    for (const w of ours) if (theirs.has(w)) n += w === first ? 2 : 1;
    return n;
  };
  const ranked = sameBirth.map((c) => ({ c, n: score(c) })).sort((x, y) => y.n - x.n);
  const [top, next] = ranked;
  return top && top.n > 0 && top.n > (next?.n ?? 0) ? top.c : null;
}

/**
 * Fallback when no birth date matches (our date can be off, or only a year):
 * same birth year and the full name matches exactly, and only one person fits.
 */
function sameYearFullName(
  candidates: AfProfile[],
  player: { name: string; birth: string },
): AfProfile | null {
  const year = player.birth.slice(0, 4);
  const ours = normName(player.name.replace(/\s*\(.*?\)\s*/g, " "));
  const fits = uniqueById(
    candidates.filter((c) => {
      if (!c.birth?.startsWith(year)) return false;
      const full = normName(`${c.firstname ?? ""} ${c.lastname ?? ""}`);
      return full === ours || normName(c.name) === ours;
    }),
  );
  return fits.length === 1 ? (fits[0] ?? null) : null;
}

function uniqueById<T extends { id: number }>(xs: T[]): T[] {
  const seen = new Map<number, T>();
  for (const x of xs) if (!seen.has(x.id)) seen.set(x.id, x);
  return [...seen.values()];
}
