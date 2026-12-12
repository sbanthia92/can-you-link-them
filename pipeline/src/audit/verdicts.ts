/**
 * A verdict for every pair of players: linked (with the club and shared years),
 * unsure, or not linked. Only proven links are "linked". Pure functions.
 */
import type { TouchPair, WikiStint } from "./pairs";
import { pairKey, pairKind } from "./pairs";
import type { CheckResult } from "./seasons";

export type Verdict = "linked" | "unsure" | "not linked";

export interface Link {
  club: string;
  from: number;
  to: number;
}

/**
 * True if loans away could cover the whole time two stints surely overlap.
 * At year precision that time runs from the end of year `from` to the start of
 * year `to`, so every year from..to must be inside some loan for it to be covered.
 */
export function loansCover(from: number, to: number, loans: WikiStint[], nowYear: number): boolean {
  for (let y = from; y <= to; y++) {
    if (!loans.some((l) => l.startYear <= y && (l.endYear ?? nowYear) >= y)) return false;
  }
  return true;
}

export interface PairTable {
  links: Map<string, Link>;
  unsure: Set<string>;
}

/**
 * Every pair that shares a club year gets linked or unsure; all others are not linked.
 * - Full shared season: linked, unless loans away (either player, at another club)
 *   could cover the whole shared time; then unsure.
 * - One shared year: `decideTouch` says proven (linked), none (no link from it) or unproven (unsure).
 * A pair linked at any club is linked.
 */
export function buildPairTable(
  stints: WikiStint[],
  nowYear: number,
  decideTouch: (key: string, touches: TouchPair[]) => CheckResult,
): PairTable {
  const loansBy = new Map<string, WikiStint[]>();
  for (const s of stints) if (s.loan) loansBy.set(s.player, [...(loansBy.get(s.player) ?? []), s]);
  const awayLoans = (p: string, club: string) =>
    (loansBy.get(p) ?? []).filter((l) => l.clubQid !== club);

  const byClub = new Map<string, WikiStint[]>();
  for (const s of stints) byClub.set(s.clubQid, [...(byClub.get(s.clubQid) ?? []), s]);

  const links = new Map<string, Link>();
  const unsure = new Set<string>();
  const touches = new Map<string, TouchPair[]>();
  for (const group of byClub.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        if (a.player === b.player) continue;
        const key = pairKey(a.player, b.player);
        const from = Math.max(a.startYear, b.startYear);
        const to = Math.min(a.endYear ?? nowYear, b.endYear ?? nowYear);
        const kind = pairKind(a, b, nowYear);
        if (kind === "full") {
          const loans = [...awayLoans(a.player, a.clubQid), ...awayLoans(b.player, b.clubQid)];
          if (loansCover(from, to, loans, nowYear)) unsure.add(key);
          else if (!links.has(key)) links.set(key, { club: a.clubQid, from, to });
        } else if (kind === "touch") {
          touches.set(key, [...(touches.get(key) ?? []), { a, b, year: from }]);
        }
      }
    }
  }
  for (const [key, list] of touches) {
    if (links.has(key)) continue;
    const r = decideTouch(key, list);
    if (r === "proven") {
      const t = list[0]!;
      links.set(key, { club: t.a.clubQid, from: t.year, to: t.year });
    } else if (r === "unproven") {
      unsure.add(key);
    }
  }
  for (const key of links.keys()) unsure.delete(key);
  return { links, unsure };
}

export function verdict(table: PairTable, a: string, b: string): Verdict {
  const key = pairKey(a, b);
  if (table.links.has(key)) return "linked";
  if (table.unsure.has(key)) return "unsure";
  return "not linked";
}

/** Largest group of players connected through linked pairs. */
export function largestGroup(players: string[], links: Iterable<string>): Set<string> {
  const adj = new Map<string, string[]>(players.map((p) => [p, []]));
  for (const key of links) {
    const [a, b] = key.split("|") as [string, string];
    if (!adj.has(a) || !adj.has(b)) continue;
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  const seen = new Set<string>();
  let best = new Set<string>();
  for (const start of players) {
    if (seen.has(start)) continue;
    const group = new Set([start]);
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      for (const n of adj.get(stack.pop()!) ?? []) {
        if (!seen.has(n)) {
          seen.add(n);
          group.add(n);
          stack.push(n);
        }
      }
    }
    if (group.size > best.size) best = group;
  }
  return best;
}
