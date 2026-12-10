/**
 * M1 data spike: reads pipeline/raw (no internet) and prints the numbers for docs/spike.md.
 * Run: pnpm --filter @cylt/pipeline spike
 */
import type { RawPlayer, RawStint, RawTeam, SpotCheckPage } from "../wikidata/raw";
import { loadGz } from "../wikidata/raw";
import type { Rule } from "./dates";
import { DAY, MONTH, YEAR, dateRange } from "./dates";
import type { SpikeStint } from "./graph";
import { bfs, buildGraph } from "./graph";

const NATIONAL_TYPES = new Set(["Q6979593", "Q1194951"]);
const NATIONAL_NAME = /national|\bU-?\d{2}\b|under-?\d{2}|olympic/i;
const YOUTH_NAME =
  /\b(B|C|II|III)$|\bB team\b|reserves?\b|youth|juniors?|academy|primavera|castilla|\bjong\b|amateurs?\b|\bU\d{2}\b|under-\d{2}|\bsub-\d{2}\b/i;
const today = Math.floor(Date.now() / 86_400_000);
const y1990 = Date.UTC(1990, 0, 1) / 86_400_000;

function pct(n: number, d: number): string {
  return d ? `${((100 * n) / d).toFixed(1)}%` : "-";
}

/** Seeded RNG so the 200 random pairs are the same on every run. */
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function main() {
  const players = loadGz<RawPlayer[]>("players.json.gz");
  const stints = loadGz<RawStint[]>("stints.json.gz");
  const teams = loadGz<RawTeam[]>("teams.json.gz");
  const spot = loadGz<SpotCheckPage[]>("spotcheck.json.gz");
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => playerById.get(id)?.name ?? teamById.get(id)?.name ?? id;
  const out: string[] = [];
  const log = (s = "") => out.push(s);

  log(`## Raw data\n`);
  log(`- Players: ${players.length}, stints: ${stints.length}, teams: ${teams.length}`);

  // --- Team filter (spike heuristic; M2 does this properly) ---
  const isNational = (t?: RawTeam) =>
    !!t && (t.types.some((x) => NATIONAL_TYPES.has(x)) || NATIONAL_NAME.test(t.name ?? ""));
  const isYouth = (t?: RawTeam) => !!t && YOUTH_NAME.test(t.name ?? "");
  let national = 0;
  let youth = 0;
  const clubStints = stints.filter((s) => {
    const t = teamById.get(s.team);
    if (isNational(t)) return (void national++, false);
    if (isYouth(t)) return (void youth++, false);
    return true;
  });
  log(
    `- Dropped ${national} national-team and ${youth} youth/reserve/B stints; ${clubStints.length} club stints left`,
  );
  const acq: Record<string, number> = {};
  for (const s of clubStints) if (s.acquisition) acq[s.acquisition] = (acq[s.acquisition] ?? 0) + 1;
  const topAcq = Object.entries(acq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  log(
    `- Stints with a "how acquired" (P1642) value: ${topAcq.map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`,
  );

  // --- Precision ---
  log(`\n## Date precision (club stints)\n`);
  const prec = (p: number | null) =>
    p === null
      ? "missing"
      : p >= DAY
        ? "day"
        : p === MONTH
          ? "month"
          : p === YEAR
            ? "year"
            : "coarser";
  for (const which of ["start", "end"] as const) {
    const counts: Record<string, number> = {};
    for (const s of clubStints) {
      const k = prec(which === "start" ? s.startPrecision : s.endPrecision);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    log(
      `- ${which}: ` +
        ["day", "month", "year", "coarser", "missing"]
          .map((k) => `${k} ${pct(counts[k] ?? 0, clubStints.length)}`)
          .join(", "),
    );
  }

  // --- Spans ---
  const lastStart = new Map<string, number>();
  for (const s of clubStints) {
    const r = s.start && s.startPrecision ? dateRange(s.start, s.startPrecision) : null;
    if (r) lastStart.set(s.player, Math.max(lastStart.get(s.player) ?? -Infinity, r[0]));
  }
  let noStart = 0;
  let noEnd = 0;
  let pre1990 = 0;
  let ongoing = 0;
  const spans: SpikeStint[] = [];
  for (const s of clubStints) {
    const st = s.start && s.startPrecision ? dateRange(s.start, s.startPrecision) : null;
    if (!st) {
      noStart++;
      continue;
    }
    let en = s.end && s.endPrecision ? dateRange(s.end, s.endPrecision) : null;
    let endPrec = s.endPrecision ?? DAY;
    if (!en) {
      // No end date: treat as current only if it's the player's latest stint and recent.
      if (lastStart.get(s.player) === st[0] && st[0] >= Date.UTC(2012, 0, 1) / 86_400_000) {
        en = [today, today];
        endPrec = DAY;
        ongoing++;
      } else {
        noEnd++;
        continue;
      }
    }
    if (en[1] < y1990) {
      pre1990++;
      continue;
    }
    spans.push({
      player: s.player,
      team: s.team,
      startLo: st[0],
      startHi: st[1],
      endLo: en[0],
      endHi: en[1],
      precision: Math.min(s.startPrecision!, endPrec),
    });
  }
  log(`\n## Usable stints\n`);
  log(
    `- Usable: ${spans.length} (${pct(spans.length, clubStints.length)}). Dropped: ${noStart} no start date, ${noEnd} no end date, ${pre1990} ended before 1990. Treated as current: ${ongoing}`,
  );
  const byP: Record<string, number> = {};
  for (const s of spans) {
    const k = prec(s.precision);
    byP[k] = (byP[k] ?? 0) + 1;
  }
  log(
    `- Both dates at least: day ${pct(byP.day ?? 0, spans.length)}, month ${pct(byP.month ?? 0, spans.length)}, year ${pct(byP.year ?? 0, spans.length)}`,
  );

  // --- Pool: top 5000 by sitelinks with a usable stint ---
  const withStints = new Set(spans.map((s) => s.player));
  const ranked = players
    .filter((p) => withStints.has(p.id))
    .sort((a, b) => b.sitelinks - a.sitelinks);
  const pool = new Set(ranked.slice(0, 5000).map((p) => p.id));
  const famous = ranked.slice(0, 500).map((p) => p.id);
  const poolSpans = spans.filter((s) => pool.has(s.player));
  log(
    `- Pool: top ${pool.size} by Wikipedia language count (min ${playerById.get(ranked[Math.min(4999, ranked.length - 1)]!.id)!.sitelinks}); famous = top 500 (min ${playerById.get(famous.at(-1)!)!.sitelinks})`,
  );

  const findByName = (n: string) => ranked.find((p) => p.name === n)?.id;
  const haaland = findByName("Erling Haaland");
  const henry = findByName("Thierry Henry");

  for (const rule of ["day", "month", "certain"] as Rule[]) {
    const g = buildGraph(poolSpans, rule);
    let sure = 0;
    let unsure = 0;
    for (const edges of g.values())
      for (const e of edges) {
        if (e.sure) sure++;
        else unsure++;
      }
    log(`\n## Sure-link rule: "${rule}"\n`);
    log(
      `- Links in pool: ${sure / 2} sure, ${unsure / 2} unsure (${pct(sure, sure + unsure)} sure)`,
    );
    if (haaland && henry) {
      const path = bfs(g, haaland, henry);
      if (!path) log(`- Haaland → Henry: no sure path`);
      else {
        log(`- Haaland → Henry: ${path.length - 1} links`);
        for (let i = 1; i < path.length; i++) {
          const e = g.get(path[i - 1]!)!.find((x) => x.to === path[i])!;
          log(
            `  - ${name(path[i - 1]!)} → ${name(path[i]!)}: ${name(e.team)} ${e.years[0]}–${e.years[1]}`,
          );
        }
      }
    }
    const rand = rng(42);
    const spread: Record<string, number> = {};
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      const a = famous[Math.floor(rand() * famous.length)]!;
      let b = famous[Math.floor(rand() * famous.length)]!;
      while (b === a) b = famous[Math.floor(rand() * famous.length)]!;
      const p = bfs(g, a, b);
      const k = p ? String(p.length - 1) : "none";
      spread[k] = (spread[k] ?? 0) + 1;
    }
    const ms = (performance.now() - t0) / 200;
    log(
      `- Par over 200 random famous pairs: ` +
        Object.keys(spread)
          .sort()
          .map((k) => `${k}: ${spread[k]}`)
          .join(", "),
    );
    log(
      `- Par 3 or 4: ${pct((spread["3"] ?? 0) + (spread["4"] ?? 0), 200)}. Average BFS: ${ms.toFixed(2)} ms`,
    );
  }

  // --- Spot check: Wikipedia infobox vs Wikidata ---
  log(`\n## Spot check data\n`);
  for (const page of spot) {
    log(`### ${page.title} (${page.wikidataId ?? "?"})`);
    log(`Wikipedia: ${page.rows.map((r) => `${r.years} ${r.club}`).join("; ")}`);
    const mine = stints
      .filter((s) => s.player === page.wikidataId)
      .filter((s) => !isNational(teamById.get(s.team)))
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))
      .map(
        (s) =>
          `${s.start?.slice(0, s.startPrecision === YEAR ? 4 : 7) ?? "?"}–${s.end?.slice(0, s.endPrecision === YEAR ? 4 : 7) ?? ""} ${name(s.team)}${isYouth(teamById.get(s.team)) ? " [youth]" : ""}`,
      );
    log(`Wikidata: ${mine.join("; ")}\n`);
  }
  console.log(out.join("\n"));
}

main();
