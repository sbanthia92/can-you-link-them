/**
 * AI date pass (build time only, never live). For players in unsure pairs, one
 * Claude call reads the player's own Wikipedia article and lists the exact dates
 * it states for joining, leaving and loans, each with a word-for-word quote.
 * Code keeps only facts whose quote is really on the page. Writes
 * raw/ai-dates.json.gz (checked facts as club rows) and review/ai-dates-spotcheck.md.
 * Needs ANTHROPIC_API_KEY (repo secret) and the internet: runs in GitHub Actions.
 * AI_TOP: only players ranked this high or better (default 1000; "all" for everyone).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import type { ClubRow } from "../audit/club-presence";
import type { PackPlayer } from "../audit/club-pairs";
import { wikitexts } from "../audit/fetch/wiki";
import { loadGz, saveGz } from "../wikidata/raw";
import type { AiFact } from "./dates";
import { FACTS_SCHEMA, checkFacts, cleanWikitext, factsToRows } from "./dates";

const MODEL = "claude-haiku-5-5";
const CACHE = ".cache/apifootball/ai"; // inside the job's saved cache, so re-runs cost nothing
const nowYear = new Date().getUTCFullYear();

const SYSTEM = `You read a footballer's Wikipedia article and list the exact dates it states for his club career.
For each club spell (numbered in the list you are given), give only dates the article states with at least a month:
- joined: when he joined that club's senior squad (signed, or was promoted to the first team). Not youth academy dates.
- left: when he left that club (transfer, release, or end of a loan spell).
- loan_start / loan_end: start and end of a loan spell (only for spells marked as loans).
- first_team_debut: the day of his first senior competitive appearance for that club.
Rules: date is YYYY-MM-DD, or YYYY-MM if the article gives only the month. Never guess or infer a date.
quote must be copied word for word from the article (one sentence or less) and must contain the date's year.
If the article gives no month for something, leave it out. An empty list is fine.`;

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set (repo secret)");
  const pack = loadGz<{ players: PackPlayer[] & { wikipedia?: string }[] }>("links.json.gz");
  const players = pack.players as (PackPlayer & { wikipedia?: string })[];
  const rank = new Map(players.map((p, i) => [p.id, i]));
  const top = process.env.AI_TOP === "all" ? players.length : Number(process.env.AI_TOP || 1000);
  const unsure = loadGz<{ verdicts: [string, string, string, string][] }>(
    "club-verdicts.json.gz",
  ).verdicts.filter((v) => v[2] === "unsure" && rank.get(v[0])! < top && rank.get(v[1])! < top);
  const wanted = [...new Set(unsure.flatMap((v) => [v[0], v[1]]))].map(
    (id) => players[rank.get(id)!]!,
  );
  console.log(`${unsure.length} unsure pairs in the top ${top}; ${wanted.length} players to read`);

  mkdirSync(CACHE, { recursive: true });
  const cached = (p: PackPlayer) => `${CACHE}/${p.id}.json`;
  const todo = wanted.filter((p) => !existsSync(cached(p)));
  const titles = todo.map((p) => p.wikipedia ?? p.name);
  const texts = await wikitexts(titles);
  const client = new Anthropic({ maxRetries: 6 });
  let calls = 0;
  let inTok = 0;
  let outTok = 0;
  const ask = async (p: (typeof wanted)[number], text: string) => {
    const spells = p.clubs
      .map((c, i) => `${i}. ${c.name}, ${c.from}–${c.to ?? "now"}${c.loan ? " (loan)" : ""}`)
      .join("\n");
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "low", format: { type: "json_schema", schema: FACTS_SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Player: ${p.name}\nClub spells:\n${spells}\n\nArticle:\n${text}`,
        },
      ],
    });
    calls++;
    inTok += res.usage.input_tokens;
    outTok += res.usage.output_tokens;
    if (res.stop_reason !== "end_turn") return { facts: [], stop: res.stop_reason };
    const block = res.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") return { facts: [], stop: "no text" };
    return { ...(JSON.parse(block.text) as { facts: AiFact[] }), stop: res.stop_reason };
  };
  // A few calls at a time.
  const queue = todo.filter((p, i) => texts.has(titles[i]!));
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const raw = texts.get(p.wikipedia ?? p.name)!;
      const text = cleanWikitext(raw).slice(0, 60_000);
      try {
        const answer = await ask(p, text);
        writeFileSync(cached(p), JSON.stringify({ ...answer, text }));
      } catch (e) {
        console.warn(`${p.name}: ${(e as Error).message.slice(0, 120)}`);
      }
      if (calls % 100 === 0) console.log(`AI calls ${calls}, tokens in ${inTok} out ${outTok}`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`AI calls ${calls}, tokens in ${inTok} out ${outTok}`);

  const rows: [string, ClubRow][] = [];
  const played: [string, string, string][] = [];
  const spot: string[] = [];
  let given = 0;
  let kept = 0;
  for (const p of wanted) {
    if (!existsSync(cached(p))) continue;
    const a = JSON.parse(readFileSync(cached(p), "utf8")) as { facts: AiFact[]; text: string };
    const ok = checkFacts(a.facts, p, a.text, nowYear);
    given += a.facts.length;
    kept += ok.length;
    const r = factsToRows(ok, p, nowYear);
    rows.push(...r.rows);
    played.push(...r.played);
    for (const f of ok) {
      spot.push(`- **${p.name}**, ${p.clubs[f.spell]!.name}: ${f.kind} ${f.date}. "${f.quote}"`);
    }
  }
  saveGz("ai-dates.json.gz", {
    meta: {
      built: new Date().toISOString().slice(0, 10),
      source: `Dates read by ${MODEL} from English Wikipedia player articles (CC BY-SA); kept only with a word-for-word quote found on the page.`,
    },
    rows,
    played,
  });
  // Spot check: every 1 in N kept facts, about 30.
  const step = Math.max(1, Math.floor(spot.length / 30));
  mkdirSync("review", { recursive: true });
  writeFileSync(
    "review/ai-dates-spotcheck.md",
    [
      "# AI date pass: spot check",
      "",
      `${wanted.length} players read; ${given} dates given, ${kept} kept (quote found on the page, year inside the spell).`,
      `${rows.length} club rows and ${played.length} debut days for the same-squad check.`,
      "",
      "Check each against the player's Wikipedia article:",
      "",
      ...spot.filter((_, i) => i % step === 0).slice(0, 30),
      "",
    ].join("\n"),
  );
  console.log(
    `dates given ${given}, kept ${kept}; rows ${rows.length}, debut days ${played.length}`,
  );
}

await main();
