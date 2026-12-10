/** Teammate graph and BFS for the spike. The real engine version comes in M3. */
import type { Rule, Span } from "./dates";
import { isSure, overlap, overlapYears } from "./dates";

export interface SpikeStint extends Span {
  player: string;
  team: string;
}

export interface Edge {
  to: string;
  team: string;
  years: [number, number];
  sure: boolean;
}

/** Build an adjacency list. Unsure (possible-only) links are kept with sure = false. */
export function buildGraph(stints: SpikeStint[], rule: Rule): Map<string, Edge[]> {
  const adj = new Map<string, Edge[]>();
  const add = (a: SpikeStint, b: SpikeStint, sure: boolean) => {
    const years = overlapYears(a, b);
    const list = adj.get(a.player) ?? [];
    const existing = list.find((e) => e.to === b.player);
    if (!existing) list.push({ to: b.player, team: a.team, years, sure });
    else if (sure && !existing.sure) Object.assign(existing, { team: a.team, years, sure });
    adj.set(a.player, list);
  };
  const byTeam = new Map<string, SpikeStint[]>();
  for (const s of stints) byTeam.set(s.team, [...(byTeam.get(s.team) ?? []), s]);
  for (const group of byTeam.values()) {
    group.sort((x, y) => x.startLo - y.startLo);
    for (let i = 0; i < group.length; i++) {
      const a = group[i]!;
      for (let j = i + 1; j < group.length; j++) {
        const b = group[j]!;
        if (b.startLo > a.endHi) break; // sorted by start: no later stint can overlap a
        if (a.player === b.player || overlap(a, b) === "none") continue;
        const sure = isSure(a, b, rule);
        add(a, b, sure);
        add(b, a, sure);
      }
    }
  }
  return adj;
}

/** Shortest path over sure links (player ids, start to target), or null. */
export function bfs(adj: Map<string, Edge[]>, start: string, target: string): string[] | null {
  if (start === target) return [start];
  const prev = new Map<string, string>([[start, start]]);
  let frontier = [start];
  while (frontier.length) {
    const next: string[] = [];
    for (const p of frontier) {
      for (const e of adj.get(p) ?? []) {
        if (!e.sure || prev.has(e.to)) continue;
        prev.set(e.to, p);
        if (e.to === target) {
          const path = [target];
          while (path[0] !== start) path.unshift(prev.get(path[0]!)!);
          return path;
        }
        next.push(e.to);
      }
    }
    frontier = next;
  }
  return null;
}
