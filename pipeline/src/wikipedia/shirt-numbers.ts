/**
 * Shirt numbers per player, club and season, read from English Wikipedia's club
 * season pages (CC BY-SA). Only for show on the pitch: links never depend on them.
 * A number that is missing, or given twice with different values, is left out.
 */

/** "2010-11 Chelsea F.C. season": the page names to try for each club in the pack. */
export const PAGE_NAMES: Record<string, string[]> = {
  "1899 Hoffenheim": ["TSG 1899 Hoffenheim"],
  Ajaccio: ["AC Ajaccio"],
  Alaves: ["Deportivo Alavés"],
  Almeria: ["UD Almería"],
  Amiens: ["Amiens SC"],
  Angers: ["Angers SCO"],
  Arles: ["AC Arles-Avignon", "AC Arles"],
  Arsenal: ["Arsenal F.C."],
  "Aston Villa": ["Aston Villa F.C."],
  Atalanta: ["Atalanta BC"],
  "Athletic Club": ["Athletic Bilbao"],
  "Atletico Madrid": ["Atlético Madrid"],
  Auxerre: ["AJ Auxerre"],
  Barcelona: ["FC Barcelona"],
  Bari: ["AS Bari", "SSC Bari"],
  Bastia: ["SC Bastia"],
  "Bayer Leverkusen": ["Bayer 04 Leverkusen"],
  "Bayern München": ["FC Bayern Munich"],
  Benevento: ["Benevento Calcio"],
  Birmingham: ["Birmingham City F.C."],
  Blackburn: ["Blackburn Rovers F.C."],
  Blackpool: ["Blackpool F.C."],
  Bologna: ["Bologna FC 1909"],
  Bolton: ["Bolton Wanderers F.C."],
  Bordeaux: ["FC Girondins de Bordeaux"],
  Bournemouth: ["AFC Bournemouth"],
  Brentford: ["Brentford F.C."],
  Brescia: ["Brescia Calcio"],
  Brighton: ["Brighton & Hove Albion F.C."],
  Burnley: ["Burnley F.C."],
  Cadiz: ["Cádiz CF"],
  Caen: ["Stade Malherbe Caen", "SM Caen"],
  Cagliari: ["Cagliari Calcio"],
  Cardiff: ["Cardiff City F.C."],
  Carpi: ["Carpi FC 1909"],
  Catania: ["Calcio Catania"],
  "Celta Vigo": ["RC Celta de Vigo", "Celta de Vigo"],
  Cesena: ["AC Cesena"],
  Chelsea: ["Chelsea F.C."],
  Chievo: ["AC ChievoVerona"],
  "Clermont Foot": ["Clermont Foot", "Clermont Foot 63"],
  Como: ["Como 1907"],
  Cordoba: ["Córdoba CF"],
  Coventry: ["Coventry City F.C."],
  Cremonese: ["US Cremonese"],
  Crotone: ["FC Crotone"],
  "Crystal Palace": ["Crystal Palace F.C."],
  "Deportivo La Coruna": ["Deportivo de La Coruña"],
  Dijon: ["Dijon FCO"],
  Eibar: ["SD Eibar"],
  Elche: ["Elche CF"],
  Empoli: ["Empoli FC"],
  Espanyol: ["RCD Espanyol"],
  "Estac Troyes": ["ES Troyes AC", "Troyes AC"],
  Everton: ["Everton F.C."],
  "Evian TG": ["Thonon Évian F.C.", "Evian Thonon Gaillard F.C."],
  "FSV Mainz 05": ["1. FSV Mainz 05"],
  Fiorentina: ["ACF Fiorentina"],
  Frosinone: ["Frosinone Calcio"],
  Fulham: ["Fulham F.C."],
  "Gazelec FC Ajaccio": ["Gazélec Ajaccio"],
  Genoa: ["Genoa CFC"],
  Getafe: ["Getafe CF"],
  Girona: ["Girona FC"],
  Guingamp: ["En Avant Guingamp", "En Avant de Guingamp"],
  "Hellas Verona": ["Hellas Verona FC"],
  Huddersfield: ["Huddersfield Town A.F.C."],
  Huesca: ["SD Huesca"],
  "Hull City": ["Hull City A.F.C."],
  Hércules: ["Hércules CF"],
  Inter: ["Inter Milan"],
  Ipswich: ["Ipswich Town F.C."],
  Juventus: ["Juventus FC"],
  "Las Palmas": ["UD Las Palmas"],
  Lazio: ["SS Lazio"],
  "Le Havre": ["Le Havre AC"],
  "Le Mans": ["Le Mans FC"],
  Lecce: ["US Lecce"],
  Leeds: ["Leeds United F.C."],
  Leganes: ["CD Leganés"],
  Leicester: ["Leicester City F.C."],
  Lens: ["RC Lens"],
  Levante: ["Levante UD"],
  Lille: ["Lille OSC"],
  Liverpool: ["Liverpool F.C."],
  Livorno: ["AS Livorno Calcio"],
  Lorient: ["FC Lorient"],
  Luton: ["Luton Town F.C."],
  Lyon: ["Olympique Lyonnais"],
  Malaga: ["Málaga CF"],
  Mallorca: ["RCD Mallorca"],
  "Manchester City": ["Manchester City F.C."],
  "Manchester United": ["Manchester United F.C."],
  Marseille: ["Olympique de Marseille"],
  Metz: ["FC Metz"],
  Middlesbrough: ["Middlesbrough F.C."],
  Monaco: ["AS Monaco FC"],
  Montpellier: ["Montpellier HSC"],
  Monza: ["AC Monza"],
  Nancy: ["AS Nancy Lorraine", "AS Nancy"],
  Nantes: ["FC Nantes"],
  Napoli: ["SSC Napoli"],
  Newcastle: ["Newcastle United F.C."],
  Nice: ["OGC Nice"],
  Nimes: ["Nîmes Olympique"],
  Norwich: ["Norwich City F.C."],
  "Nottingham Forest": ["Nottingham Forest F.C."],
  Novara: ["Novara Calcio"],
  Osasuna: ["CA Osasuna"],
  Oviedo: ["Real Oviedo"],
  Palermo: ["US Città di Palermo"],
  "Paris Saint Germain": ["Paris Saint-Germain FC"],
  Parma: ["Parma Calcio 1913", "Parma FC"],
  Pescara: ["Delfino Pescara 1936"],
  Pisa: ["Pisa SC"],
  QPR: ["Queens Park Rangers F.C."],
  "Racing Santander": ["Racing de Santander"],
  Reading: ["Reading F.C."],
  "Real Madrid": ["Real Madrid CF"],
  Reims: ["Stade de Reims"],
  Rennes: ["Stade Rennais FC"],
  "Robur Siena": ["AC Siena"],
  "SV Elversberg": ["SV Elversberg", "SV 07 Elversberg"],
  "Saint Etienne": ["AS Saint-Étienne"],
  Salernitana: ["US Salernitana 1919"],
  Sampdoria: ["UC Sampdoria"],
  Sassuolo: ["US Sassuolo Calcio"],
  Sevilla: ["Sevilla FC"],
  "Sheffield Utd": ["Sheffield United F.C."],
  Sochaux: ["FC Sochaux-Montbéliard"],
  Southampton: ["Southampton F.C."],
  Spal: ["SPAL"],
  Spezia: ["Spezia Calcio"],
  "Sporting Gijon": ["Sporting de Gijón"],
  "Stoke City": ["Stoke City F.C."],
  Strasbourg: ["RC Strasbourg Alsace"],
  Sunderland: ["Sunderland A.F.C."],
  Swansea: ["Swansea City A.F.C."],
  Torino: ["Torino FC"],
  Tottenham: ["Tottenham Hotspur F.C."],
  Toulouse: ["Toulouse FC"],
  Udinese: ["Udinese Calcio"],
  "Union Berlin": ["1. FC Union Berlin"],
  Valencia: ["Valencia CF"],
  Valenciennes: ["Valenciennes FC"],
  Valladolid: ["Real Valladolid"],
  Venezia: ["Venezia FC"],
  Villarreal: ["Villarreal CF"],
  Watford: ["Watford F.C."],
  "Werder Bremen": ["SV Werder Bremen"],
  "West Brom": ["West Bromwich Albion F.C."],
  "West Ham": ["West Ham United F.C."],
  Wigan: ["Wigan Athletic F.C."],
  Wolves: ["Wolverhampton Wanderers F.C."],
  Zaragoza: ["Real Zaragoza"],
};

const dash = (s: number) => `${s}–${String(s + 1).slice(2)}`;

/** Page titles to ask for. A club without an entry uses its own name. */
export const pageTitles = (club: string, season: number): string[] =>
  (PAGE_NAMES[club] ?? [club]).map((n) => `${dash(season)} ${n} season`);

/**
 * Whether the page Wikipedia answered with is the page asked for. Some season
 * titles redirect to the club's own page, which has today's numbers, so the
 * answer must be that season, and one of this club's names.
 */
export function rightPage(club: string, season: number, title: string): boolean {
  return pageTitles(club, season).some((t) => t.toLowerCase() === title.toLowerCase());
}

const LETTERS: Record<string, string> = { ø: "o", ł: "l", đ: "d", ı: "i", ß: "ss", æ: "ae" };

/** A name without accents, case or punctuation, to compare across sources. */
export const plainName = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[øłđıßæ]/g, (c) => LETTERS[c]!)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const SKIP =
  /transfer|loan|youth|reserve|academy|staff|coach|sponsor|fixture|result|women|under|primavera|new contract|pre-season|award|history|legend|retired|scorer|captain/i;

/** Names a table cell links to: {{sortname}}, then [[page|label]] both ways. */
function namesIn(cell: string): string[] {
  const out: string[] = [];
  for (const m of cell.matchAll(/\{\{\s*sortname\s*\|([^|}]+)\|([^|}]+)/gi))
    out.push(`${m[1]!.trim()} ${m[2]!.trim()}`);
  for (const m of cell.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)) {
    if (/^(file|image|category):/i.test(m[1]!)) continue;
    out.push(m[1]!.replace(/\s*\(.*\)/, "").trim());
    if (m[2]) out.push(m[2].trim());
  }
  return out;
}

/**
 * A ranking, not a squad: 1, 2, 2, 4... never leaves a gap, where shirt numbers
 * do. Top scorer tables often head this column "No." or "#" too.
 */
export function isRanking(numbers: number[]): boolean {
  const s = [...numbers].sort((a, b) => a - b);
  return s.length > 1 && s[0] === 1 && s.every((n, i) => n <= i + 1);
}

const TEMPLATE =
  /\{\{\s*(?:fs|football squad|efs|extended football squad|fb si)[ _]?\w*[ _]?\w*\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi;
const NUMBER_HEAD =
  /^(no\.?|n\.?|#|number|squad no\.?|squad number|shirt number|shirt no\.?|n°|nº|jersey( number)?|num\.?|kit no\.?)(\W.*)?$/;

type Row = [names: string[], number: number];

function tableRows(table: string): Row[] {
  const out: Row[] = [];
  let col = -1;
  for (const row of table.split(/\n\|-[^\n]*/)) {
    const cells: string[] = [];
    for (const line of row.split("\n")) {
      if (line.startsWith("{|") || line.startsWith("|+")) continue;
      if (/^[|!]/.test(line)) cells.push(...line.slice(1).split(/\|\||!!/));
      else if (cells.length) cells[cells.length - 1] += ` ${line}`;
    }
    // Drop cell styling: `style="..." | 10`
    const value = cells.map((c) =>
      c.replace(/^\s*(?:[\w-]+\s*=\s*(?:"[^"]*"|[^\s|"[{]+)\s*)+\|(?!\|)/, ""),
    );
    const head = value.map((c) =>
      c
        .replace(/\[\[[^\]|]*\||[[\]']|\{\{(?:abbr|tooltip)\|/gi, "")
        .trim()
        .toLowerCase(),
    );
    const at = head.findIndex((h) => NUMBER_HEAD.test(h));
    if (at >= 0 && head.some((h) => /player|name/.test(h))) {
      col = at;
      continue;
    }
    if (col < 0 || col >= value.length) continue;
    const no = /^\W*(\d{1,2})\W*$/.exec(value[col]!.replace(/'''?|\{\{0\}\}/g, "").trim());
    if (!no) continue;
    for (const c of value.slice(col + 1, col + 5)) {
      const names = namesIn(c.replace(/\{\{flag[^}]*\}\}/gi, ""));
      if (names.length) {
        out.push([names, Number(no[1])]);
        break;
      }
    }
  }
  return out;
}

/** Every shirt number a season page gives each player, by plain name. */
export function numbersOnPage(wikitext: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  const add = (rows: Row[]) => {
    for (const [names, no] of rows)
      for (const n of names) {
        const key = plainName(n);
        if (key) out.set(key, (out.get(key) ?? new Set()).add(no));
      }
  };
  const text = wikitext.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "");
  for (const section of text.split(/\n(?===)/)) {
    const head = section.split("\n", 1)[0]!;
    if (head.startsWith("=") && SKIP.test(head)) continue;
    for (const m of section.matchAll(TEMPLATE)) {
      const no = /\b(?:no|number|n)\s*=\s*(\d{1,2})\b/.exec(m[1]!);
      const who = /\b(?:name|player|p)\s*=\s*((?:\[\[[^\]]*\]\]|\{\{[^{}]*\}\}|[^|])*)/.exec(m[1]!);
      if (!no || !who) continue;
      const names = namesIn(who[1]!);
      add([[names.length ? names : [who[1]!.replace(/\(.*/, "")], Number(no[1])]]);
    }
    for (const table of section.match(/\{\|[\s\S]*?\n\|\}/g) ?? []) {
      const rows = tableRows(table);
      if (!isRanking(rows.map((r) => r[1]))) add(rows);
    }
  }
  return out;
}

/**
 * The numbers of one squad by player id. Left out: players the page doesn't
 * number, numbers it gives two ways, and two squad members with the same name.
 */
export function squadNumbers(
  squad: { id: string; name: string }[],
  page: Map<string, Set<number>>,
): Map<string, number> {
  const count = new Map<string, number>();
  for (const p of squad) count.set(plainName(p.name), (count.get(plainName(p.name)) ?? 0) + 1);
  const out = new Map<string, number>();
  for (const p of squad) {
    const found = page.get(plainName(p.name));
    const [no] = found ?? [];
    if (found?.size === 1 && no && count.get(plainName(p.name)) === 1) out.set(p.id, no);
  }
  return out;
}

/** What the website serves: { playerId: [clubIndex, firstSeason, lastSeason, number, ...] }. */
export interface NumbersFile {
  source: string;
  clubs: string[];
  players: Record<string, number[]>;
}

/** Packs numbers by player, joining seasons in a row at one club with the same number. */
export function numbersFile(
  rows: { id: string; club: string; season: number; no: number }[],
): NumbersFile {
  const clubs = [...new Set(rows.map((r) => r.club))].sort();
  const at = new Map(clubs.map((c, i) => [c, i]));
  const players: Record<string, number[]> = {};
  const order = [...rows].sort(
    (a, b) =>
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) ||
      at.get(a.club)! - at.get(b.club)! ||
      a.season - b.season,
  );
  for (const { id, club, season, no } of order) {
    const list = (players[id] ??= []);
    const n = list.length;
    if (n && list[n - 4] === at.get(club) && list[n - 2] === season - 1 && list[n - 1] === no)
      list[n - 2] = season;
    else list.push(at.get(club)!, season, season, no);
  }
  return { source: "English Wikipedia club season pages, CC BY-SA 4.0", clubs, players };
}
