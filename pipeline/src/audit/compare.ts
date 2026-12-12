/** Compare one player's Wikidata stints with Wikipedia facts. Pure functions. */
import type { RawStint, RawTeam } from "../wikidata/raw";
import { parseYears } from "./parse";

export interface WikiRow {
  years: string;
  clubText: string;
  clubQid: string | null;
  loan: boolean;
}

export interface WikiMonth {
  clubQid: string;
  month: number;
  year: number;
  verb: string;
}

export interface Finding {
  kind:
    | "missing"
    | "wrong"
    | "childhood"
    | "extra"
    | "startYear"
    | "endYear"
    | "startMonth"
    | "endMonth";
  detail: string;
}

const NATIONAL_TYPES = new Set(["Q6979593", "Q1194951"]);
const NATIONAL_NAME = /national|\bU-?\d{2}\b|under-?\d{2}|olympic/i;
export const YOUTH_NAME =
  /\b(B|C|II|III)$|\bB team\b|reserves?\b|youth|juniors?|academy|primavera|castilla|atl[eè]tic\b|\bjong\b|amateurs?\b|\bU\d{2}\b|under-\d{2}|\bsub-\d{2}\b/i;

/** Senior clubs whose names look like youth teams ("Boca Juniors"). */
const SENIOR_NAMES =
  /^(Boca Juniors|Argentinos Juniors|Atl[eé]tico Junior|Junior|Chacarita Juniors|Rampla Juniors|Juniors OÖ|Beith Juniors)$/i;

/** True for youth, reserve, B and amateur sides, judged by the club name as shown. */
export function isYouthName(name: string): boolean {
  return YOUTH_NAME.test(name) && !SENIOR_NAMES.test(name.trim());
}

const year = (d: string | null) => (d ? Number(d.slice(0, 4)) : null);

export function isNationalTeam(t: RawTeam | undefined): boolean {
  return !!t && (t.types.some((x) => NATIONAL_TYPES.has(x)) || NATIONAL_NAME.test(t.name ?? ""));
}

/** Team ids that count as the same club: itself plus renamed predecessors/successors. */
function sameClub(teamId: string, teams: Map<string, RawTeam>): Set<string> {
  const t = teams.get(teamId);
  return new Set([teamId, ...(t?.replaces ?? []), ...(t?.replacedBy ?? [])]);
}

export function compareClubs(
  stints: RawStint[],
  rows: WikiRow[],
  months: WikiMonth[],
  teams: Map<string, RawTeam>,
  birthYear: number,
): Finding[] {
  const findings: Finding[] = [];
  const name = (id: string) => teams.get(id)?.name ?? id;
  const ours = stints.filter((s) => {
    const t = teams.get(s.team);
    return !isNationalTeam(t) && !YOUTH_NAME.test(t?.name ?? "");
  });
  const wiki = rows.filter((r) => r.clubQid && !isYouthName(r.clubText) && parseYears(r.years));

  const matchesWiki = (s: RawStint) => wiki.some((r) => sameClub(s.team, teams).has(r.clubQid!));
  const matchesOurs = (r: WikiRow) => ours.some((s) => sameClub(s.team, teams).has(r.clubQid!));
  const missing = wiki.filter((r) => !matchesOurs(r));
  const extra = ours.filter((s) => !matchesWiki(s));

  // An extra stint over the same years as a missing club is one wrong club.
  const usedMissing = new Set<WikiRow>();
  for (const s of extra) {
    const sy = year(s.start);
    const ey = year(s.end) ?? sy;
    const endAge = (ey ?? sy ?? birthYear) - birthYear;
    if (endAge < 17) {
      findings.push({
        kind: "childhood",
        detail: `${name(s.team)} ${sy}–${year(s.end) ?? ""} (age ${endAge})`,
      });
      continue;
    }
    const swap = missing.find((r) => {
      const [ws, we] = parseYears(r.years)!;
      return !usedMissing.has(r) && sy !== null && sy <= (we ?? 9999) && (ey ?? 9999) >= ws;
    });
    if (swap) {
      usedMissing.add(swap);
      findings.push({
        kind: "wrong",
        detail: `${name(s.team)} ${sy}–${year(s.end) ?? ""}, Wikipedia: ${swap.clubText} ${swap.years}`,
      });
    } else {
      findings.push({ kind: "extra", detail: `${name(s.team)} ${sy ?? "?"}–${year(s.end) ?? ""}` });
    }
  }
  for (const r of missing) {
    if (!usedMissing.has(r)) findings.push({ kind: "missing", detail: `${r.clubText} ${r.years}` });
  }

  // Years and months for clubs on both sides: pair each Wikipedia row with the closest stint.
  for (const r of wiki) {
    const [ws, we] = parseYears(r.years)!;
    const candidates = ours.filter((s) => sameClub(s.team, teams).has(r.clubQid!) && s.start);
    if (!candidates.length) continue;
    const s = candidates.reduce((a, b) =>
      Math.abs(year(a.start)! - ws) <= Math.abs(year(b.start)! - ws) ? a : b,
    );
    const sy = year(s.start)!;
    const ey = year(s.end);
    if (sy !== ws)
      findings.push({ kind: "startYear", detail: `${r.clubText}: ${sy}, Wikipedia ${ws}` });
    if (ey !== we) {
      findings.push({
        kind: "endYear",
        detail: `${r.clubText}: ${ey ?? "current"}, Wikipedia ${we ?? "current"}`,
      });
    }
    const clubIds = sameClub(s.team, teams);
    const has = (y: number | null, verbs: string[]) =>
      y !== null &&
      months.some((m) => clubIds.has(m.clubQid) && m.year === y && verbs.includes(m.verb));
    if (s.startPrecision === 9 && has(ws, ["join", "other"])) {
      findings.push({ kind: "startMonth", detail: `${r.clubText} start ${ws}` });
    }
    if (s.endPrecision === 9 && we !== null && has(we, ["leave", "join", "other"])) {
      findings.push({ kind: "endMonth", detail: `${r.clubText} end ${we}` });
    }
  }
  return findings;
}
