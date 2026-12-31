/** Finding clubs the league lists miss, by name. Pure functions, no network. */

/** The 18 clubs of the 2010-11 Süper Lig (İstanbul BB is now Başakşehir), as plain name parts. */
export const TURKEY_2010 = [
  ["trabzonspor"],
  ["fenerbahce"],
  ["bursaspor"],
  ["gaziantepspor"],
  ["besiktas"],
  ["kayserispor"],
  ["eskisehirspor"],
  ["galatasaray"],
  ["karabuk"],
  ["manisaspor"],
  ["antalyaspor"],
  ["basaksehir", "istanbul bb", "istanbul buyuksehir"],
  ["ankaragucu"],
  ["genclerbirligi"],
  ["sivasspor"],
  ["bucaspor"],
  ["konyaspor"],
  ["kasimpasa"],
];

/** "Beşiktaş" → "besiktas", "Kasımpaşa" → "kasimpasa". */
export const plain = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").toLowerCase().trim();

/** Clubs whose name has one of the parts; women's, youth and B teams are left out. */
export function findClubs<T extends { name: string }>(teams: T[], parts: string[]): T[] {
  return teams.filter(
    (t) => !/\bU\d\d\b| W$| II$| B$/.test(t.name) && parts.some((p) => plain(t.name).includes(p)),
  );
}
