/** Raw Wikidata records as saved under pipeline/raw, plus load/save helpers. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";

/** Wikidata time precision: 9 = year, 10 = month, 11 = day. */
export type Precision = number;

export interface RawPlayer {
  id: string;
  name: string | null;
  sitelinks: number;
  birth: string;
  nationality: string | null;
  position: string | null;
}

export interface RawStint {
  player: string;
  team: string;
  start: string | null;
  startPrecision: Precision | null;
  end: string | null;
  endPrecision: Precision | null;
  /** Wikidata item for how the player joined (e.g. a loan), if given. */
  acquisition: string | null;
}

export interface RawTeam {
  id: string;
  name: string | null;
  sitelinks: number;
  types: string[];
  leagues: string[];
  countries: string[];
  partOf: string[];
  replaces: string[];
  replacedBy: string[];
}

/** One infobox row from a Wikipedia page, used for the M1 spot check. */
export interface SpotCheckPage {
  title: string;
  wikidataId: string | null;
  rows: { years: string; club: string }[];
}

export const RAW_DIR = new URL("../../raw/", import.meta.url);

export function saveGz(name: string, data: unknown): void {
  mkdirSync(RAW_DIR, { recursive: true });
  writeFileSync(new URL(name, RAW_DIR), gzipSync(JSON.stringify(data), { level: 9 }));
}

export function loadGz<T>(name: string): T {
  return JSON.parse(gunzipSync(readFileSync(new URL(name, RAW_DIR))).toString("utf8")) as T;
}
