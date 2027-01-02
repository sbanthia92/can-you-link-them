/**
 * Plain shirt colours for the clubs: our own simple drawing, with no badge, sponsor or
 * copy of a real kit. "main", "main stripe" or "main stripe text", as hex without "#".
 */
const COLOURS: Record<string, string> = {
  "1. FC Heidenheim": "d5213a",
  "1. FC Kaiserslautern": "c8102e",
  "1. FC Köln": "f4f5f9 - d5213a",
  "1. FC Nürnberg": "9e1b32",
  "1899 Hoffenheim": "1f66c1",
  "AC Milan": "d5202f 17181c f4f5f9",
  "AS Roma": "8e1f2f - f6c244",
  Ajaccio: "c8102e f4f5f9 0b1530",
  Alaves: "1f5fc4 f4f5f9 0b1530",
  Almeria: "d92a3a f4f5f9 0b1530",
  Amiens: "f4f5f9 - 17181c",
  Angers: "17181c f4f5f9 d9b45a",
  Arles: "f2c230 - 1b3f8f",
  "Arminia Bielefeld": "1d5fb0 17181c f4f5f9",
  Arsenal: "e0222f",
  "Aston Villa": "7b1f46 - a5d3f2",
  Atalanta: "1f5fb8 17181c f4f5f9",
  "Athletic Club": "dc2432 f4f5f9 0b1530",
  "Atletico Madrid": "d8273a f4f5f9 16224f",
  Auxerre: "f4f5f9 - 2461b5",
  Barcelona: "1f4fb4 b3134f ffd75e",
  Bari: "f4f5f9 - c8102e",
  Bastia: "1f56b5",
  "Bayer Leverkusen": "d8232a 17181c f4f5f9",
  "Bayern München": "d4112b",
  Benevento: "f2c230 c8102e 17181c",
  Birmingham: "1d4fa3",
  Blackburn: "2a66bd f4f5f9 0b1530",
  Blackpool: "f26a21",
  Bologna: "1f3263 b21f35 f4f5f9",
  Bolton: "f4f5f9 - 1b2f6b",
  Bordeaux: "16244c",
  "Borussia Dortmund": "fbdc2a - 17181c",
  "Borussia Mönchengladbach": "f4f5f9 - 1d7a44",
  Bournemouth: "d3202f 17181c f4f5f9",
  Brentford: "dc2533 f4f5f9 17181c",
  Brescia: "2160b8",
  Brighton: "1d5fc2 f4f5f9 0b1530",
  Burnley: "6f1f3d - 9bd0ef",
  Cadiz: "f5d32e - 1c4fa1",
  Caen: "1c4fa1 c8102e f4f5f9",
  Cagliari: "a5192e 1b2f5f f4f5f9",
  Cardiff: "1d53b0",
  Carpi: "f4f5f9 c8102e 17181c",
  Catania: "c8242f 7fc0ea f4f5f9",
  "Celta Vigo": "8cc4ec - 0b1530",
  Cesena: "f4f5f9 - 17181c",
  Chelsea: "2463e6",
  Chievo: "f6d532 - 1c3f94",
  "Clermont Foot": "b3222f",
  Como: "1f5bb0",
  Cordoba: "f4f5f9 1d8a4e 0b1530",
  Coventry: "86c5ee - 0b1530",
  Cremonese: "c8242f a5a9b2 f4f5f9",
  Crotone: "1d3f8c c8242f f4f5f9",
  "Crystal Palace": "1e4fae d3243a f4f5f9",
  "Deportivo La Coruna": "1f62c4 f4f5f9 0b1530",
  Dijon: "d3202f",
  Eibar: "8a1f3d 2456a8 f4f5f9",
  "Eintracht Braunschweig": "f6d32d - 1c3f94",
  "Eintracht Frankfurt": "17181c c8102e f4f5f9",
  Elche: "f4f5f9 - 1d7a44",
  Empoli: "1f62c4",
  Espanyol: "1f74cc f4f5f9 0b1530",
  "Estac Troyes": "1f5bb0",
  Everton: "1c49a8",
  "Evian TG": "e0679b",
  "FC Augsburg": "f4f5f9 - c8102e",
  "FC Ingolstadt 04": "c8242f 17181c f4f5f9",
  "FC Schalke 04": "1a51ad",
  "FC St. Pauli": "5f3a28",
  "FSV Mainz 05": "d5202f",
  Fiorentina: "5b2d91",
  "Fortuna Düsseldorf": "d5202f",
  Frosinone: "f6d32d - 1c4fa1",
  Fulham: "f4f5f9 - 17181c",
  "Gazelec FC Ajaccio": "c8242f 1c3f94 f4f5f9",
  Genoa: "b3192f 1a2b55 f4f5f9",
  Getafe: "1c54b2",
  Girona: "d5202f f4f5f9 0b1530",
  "Granada CF": "c8242f f4f5f9 0b1530",
  Guingamp: "d5202f",
  "Hamburger SV": "f4f5f9 - 1b4fa0",
  "Hannover 96": "a5202c",
  "Hellas Verona": "1f3566 - f6d32d",
  "Hertha BSC": "1f5bb0 f4f5f9 0b1530",
  "Holstein Kiel": "1f5bb0",
  Huddersfield: "1f6ac0 f4f5f9 0b1530",
  Huesca: "1d3f8c b3192f f4f5f9",
  "Hull City": "f29a2e 17181c f4f5f9",
  Hércules: "1f5bb0 f4f5f9 0b1530",
  Inter: "1b59b8 17181c f4f5f9",
  Ipswich: "1f54b5",
  Juventus: "f4f5f9 17181c d5202f",
  "Las Palmas": "fbdc2a - 1c4fa1",
  Lazio: "8fcdf0 - 0b1530",
  "Le Havre": "7fc0ea 1b2f5f f4f5f9",
  "Le Mans": "c8242f - f6d32d",
  Lecce: "f6d32d c8242f 1b2f5f",
  Leeds: "f4f5f9 - 1c4fa1",
  Leganes: "1f5bb0 f4f5f9 0b1530",
  Leicester: "1c4fb5",
  Lens: "f2b92e c8242f 17181c",
  Levante: "1b3f8f a5192e f4f5f9",
  Lille: "d5202f",
  Liverpool: "d3152f",
  Livorno: "8a1f35",
  Lorient: "f0702a",
  Luton: "f0702a",
  Lyon: "f4f5f9 - 1b2f6b",
  Malaga: "6fb5e8 f4f5f9 0b1530",
  Mallorca: "d5202f - 17181c",
  "Manchester City": "79c0ec - 0b1530",
  "Manchester United": "da1f2c",
  Marseille: "f4f5f9 - 2b9ad6",
  Metz: "7a1f38",
  Middlesbrough: "d5202f",
  Monaco: "d5202f f4f5f9 0b1530",
  Montpellier: "1c3f7e - f08a3c",
  Monza: "d5202f",
  Nancy: "f4f5f9 - c8102e",
  Nantes: "f9d72c - 1d7a44",
  Napoli: "27a0dd",
  Newcastle: "17181c f4f5f9 2b9ad6",
  Nice: "d5202f 17181c f4f5f9",
  Nimes: "c8242f",
  Norwich: "f9e02c - 117a3d",
  "Nottingham Forest": "d5202f",
  Novara: "1f5bb0",
  Osasuna: "c5202f - f4f5f9",
  Oviedo: "1f56b5",
  Palermo: "ee9db8 - 17181c",
  "Paris FC": "1b2a5a",
  "Paris Saint Germain": "162a5c - f4f5f9",
  Parma: "f4f5f9 - 17181c",
  Pescara: "f4f5f9 4fa8dc 0b1530",
  Pisa: "1b2a4a 2f6fc0 f4f5f9",
  QPR: "1f5bc0 f4f5f9 0b1530",
  "RB Leipzig": "f4f5f9 - d5202f",
  "Racing Santander": "f4f5f9 - 1d7a44",
  "Rayo Vallecano": "f4f5f9 - d5202f",
  Reading: "1f5bb0 f4f5f9 0b1530",
  "Real Betis": "129150 f4f5f9 0b1530",
  "Real Madrid": "f6f7fb - 2a2f6b",
  "Real Sociedad": "1f62c4 f4f5f9 0b1530",
  Reims: "d5202f",
  Rennes: "d5202f - 17181c",
  "Robur Siena": "f4f5f9 17181c 17181c",
  "SC Freiburg": "c8202c",
  "SC Paderborn 07": "1c4fa8 17181c f4f5f9",
  "SV Darmstadt 98": "1b56b0",
  "SV Elversberg": "f4f5f9 - 17181c",
  "Saint Etienne": "0f8a45",
  Salernitana: "7a1f38",
  Sampdoria: "1c5bb5",
  Sassuolo: "149150 17181c f4f5f9",
  Sevilla: "f4f5f9 - d5202f",
  "Sheffield Utd": "dc2432 f4f5f9 17181c",
  Sochaux: "f6c92c - 1b2f6b",
  Southampton: "d8232f f4f5f9 17181c",
  "SpVgg Greuther Fürth": "f4f5f9 - 1d8a4e",
  Spal: "8cc4ec f4f5f9 0b1530",
  Spezia: "f4f5f9 - 17181c",
  "Sporting Gijon": "d5202f f4f5f9 0b1530",
  "Stade Brestois 29": "d5202f",
  "Stoke City": "d5202f f4f5f9 0b1530",
  Strasbourg: "1f74cc",
  Sunderland: "dc2432 f4f5f9 17181c",
  Swansea: "f4f5f9 - 17181c",
  Torino: "7d2136",
  Tottenham: "f6f7fb - 16224f",
  Toulouse: "5b3a92",
  Udinese: "f4f5f9 17181c 17181c",
  "Union Berlin": "d5202f",
  Valencia: "f4f5f9 - 17181c",
  Valenciennes: "d5202f",
  Valladolid: "6b2c86 f4f5f9 17181c",
  Venezia: "17181c - f08a3c",
  "VfB Stuttgart": "f4f5f9 - d5202f",
  "VfL Bochum": "24356f",
  "VfL Wolfsburg": "5cb531 - 17181c",
  Villarreal: "f9de2c - 1c3f94",
  Watford: "f9de2c 17181c d5202f",
  "Werder Bremen": "12854a",
  "West Brom": "1b2f5f f4f5f9 d5202f",
  "West Ham": "7a263a - 8fcdf0",
  Wigan: "1f5bc0 f4f5f9 0b1530",
  Wolves: "f6a821 - 17181c",
  Zaragoza: "f4f5f9 - 1c4fa1",
};

export interface Kit {
  main: string;
  stripe?: string;
  /** The name and number on it. */
  text: string;
  /** The pitch behind it while the referee checks: the club's colour, darkened. */
  deep: string;
}

/** A shirt before its club is known. */
export const PLAIN: Kit = { main: "#dfe5f0", text: "#0b1530", deep: "#2b3348" };

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return r! * 0.3 + g! * 0.59 + b! * 0.11;
};

/** The club's shirt. A club without colours here (say, newly promoted) gets a plain one. */
export function kitOf(club: string): Kit {
  const colours = COLOURS[club];
  if (!colours) return PLAIN;
  const [main, stripe = "-", text] = colours.split(" ") as [string, string?, string?];
  // A white shirt is dark by its second colour, so the pitch never turns grey.
  const tint = light(main) > 215 ? (stripe !== "-" ? stripe : (text ?? main)) : main;
  const share = light(tint) > 90 ? 0.38 : 0.55;
  const deep = rgb(tint).map((c, i) => Math.round(c * share + [11, 21, 48][i]! * (1 - share)));
  return {
    main: `#${main}`,
    ...(stripe !== "-" && { stripe: `#${stripe}` }),
    text: `#${text ?? "f4f5f9"}`,
    deep: `rgb(${deep.join(" ")})`,
  };
}

const PARTICLE = /^(da|de|del|della|den|der|di|do|dos|du|el|la|le|ten|ter|van|von)$/i;

/** The name on the back: "Kevin De Bruyne" is DE BRUYNE, "Neymar" is NEYMAR. */
export function shirtName(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  let from = words.length - 1;
  if (from > 0 && /^(jr\.?|junior|júnior)$/i.test(words[from]!)) return words[0]!.toUpperCase();
  while (from > 1 && PARTICLE.test(words[from - 1]!)) from--;
  return words.slice(Math.max(from, 0)).join(" ").toUpperCase();
}
