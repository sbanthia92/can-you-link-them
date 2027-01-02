/** The engine on the real teammate pack: known links, valid answers and speed. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { brokenPuzzles, loadGamePack, readPuzzles } from "./puzzles/puzzles";
import {
  addDays,
  checkLink,
  findAnswer,
  loadPack,
  search,
  shortestPath,
  type PackFile,
  type PackManifest,
  type SquadPackFile,
} from "@cylt/engine";

const file = JSON.parse(
  gunzipSync(readFileSync(new URL("../raw/season-links.json.gz", import.meta.url))).toString(),
) as PackFile;
const pack = loadPack(file);
const id = (name: string) => search(pack, name, 1)[0]!.id;

/** Best of 20 runs, in ms. */
function fastest(fn: () => unknown): number {
  let best = Infinity;
  for (let i = 0; i < 20; i++) {
    const t = performance.now();
    fn();
    best = Math.min(best, performance.now() - t);
  }
  return best;
}

describe("engine on the real pack", () => {
  it("loads every player and link", () => {
    expect(pack.players.length).toBe(file.players.length);
    expect(pack.nbrs.length).toBe(file.links.length * 2);
  });
  it("knows famous teammates", () => {
    expect(checkLink(pack, id("Lionel Messi"), id("Neymar"))?.club).toBe("Barcelona");
  });
  it("finds a 3-player answer between famous players", () => {
    const a = id("Lionel Messi");
    const b = id("Harry Kane");
    const ans = findAnswer(pack, a, b)!;
    const chain = [a, ...ans, b];
    expect(new Set(chain).size).toBe(5);
    for (let k = 0; k < 4; k++) expect(checkLink(pack, chain[k]!, chain[k + 1]!)).not.toBeNull();
  });
  it("runs a shortest path in under 5 ms", () => {
    const a = id("Lionel Messi");
    const b = pack.players[pack.players.length - 1]!.id; // least famous player
    expect(fastest(() => shortestPath(pack, a, b))).toBeLessThan(5);
  });
  it("finds an answer in under 50 ms", () => {
    const a = id("Cristiano Ronaldo");
    const b = id("Erling Haaland");
    expect(fastest(() => findAnswer(pack, a, b))).toBeLessThan(50);
  });
});

describe("the published game pack", () => {
  const dir = new URL("../../apps/web/public/data/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("latest.json", dir), "utf8")) as PackManifest;
  const squadFile = JSON.parse(readFileSync(new URL(manifest.file, dir), "utf8")) as SquadPackFile;
  const sp = loadPack(squadFile);

  it("matches latest.json", () => {
    expect(squadFile.meta.version).toBe(manifest.version);
    expect(squadFile.players.length).toBe(manifest.players);
  });
  it("gives exactly the same linked pairs as the pair list, with every shared season", () => {
    expect(sp.nbrs.length).toBe(pack.nbrs.length);
    // one expect at the end: ~500k links, so the loop must stay cheap
    const bad: string[] = [];
    for (const [a, b, , season] of file.links) {
      const l = checkLink(sp, a, b);
      // the link shows the club where they shared the most seasons; never before they first met
      if (!l || l.season < season || !l.seasons?.length) bad.push(`${a}|${b}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 60_000);
});

/** Shubham, Jan 2 2027: the game starts at 2005-06 in every league; nothing older may get in. */
describe("no season before 2005-06", () => {
  const FIRST = 2005;
  const raw = (name: string) =>
    JSON.parse(readFileSync(new URL(`../raw/${name}`, import.meta.url), "utf8")) as {
      squads: { season: number }[];
    };
  it("in the squad lists", () => {
    for (const name of [
      "wiki-squads.json",
      "wiki-squads-local.json",
      "squads-footballsquads.json",
      "squads-more-leagues.json",
    ]) {
      const old = raw(name).squads.filter((s) => s.season < FIRST);
      expect(old.length, name).toBe(0);
    }
  });
  it("in the links and the published pack", () => {
    expect(file.links.filter((l) => l[3] < FIRST).length).toBe(0);
    const dir = new URL("../../apps/web/public/data/", import.meta.url);
    const manifest = JSON.parse(readFileSync(new URL("latest.json", dir), "utf8")) as PackManifest;
    const squadFile = JSON.parse(readFileSync(new URL(manifest.file, dir), "utf8")) as {
      squads: [number, number, number[]][];
    };
    expect(squadFile.squads.filter((s) => s[1] < FIRST).length).toBe(0);
  });
  it("and every player has a season from 2005-06 on", () => {
    const linked = new Set(file.links.flatMap((l) => [l[0], l[1]]));
    const alone = file.players.filter((p) => !linked.has(p[0]));
    expect(alone.length).toBe(0);
  });
});

describe("the daily puzzles", () => {
  const game = loadGamePack();
  const puzzles = readPuzzles(
    new URL("../../apps/web/public/data/puzzles.json", import.meta.url).pathname,
  );
  it("are numbered one a day with no gaps", () => {
    puzzles.forEach((p, k) => {
      expect(p.number).toBe(k + 1);
      if (k) expect(p.date).toBe(addDays(puzzles[k - 1]!.date, 1));
    });
  });
  it("all from today on still work with the published pack (2 or 3 players needed)", () => {
    expect(puzzles.length).toBeGreaterThanOrEqual(360);
    // past days stay as they were played, even if newer data adds a shorter link
    // (#1 was made under the old rule; pre-2010 seasons gave #4 a 1-player link)
    const today = new Date().toISOString().slice(0, 10);
    const from = today > puzzles[1]!.date ? today : puzzles[1]!.date;
    // Jan 10, 2027 (Henderson -> Bruno Fernandes, big game day) gets a 1-player link through
    // Jonny Evans with pre-2010 seasons; this PR goes live only after that day (Shubham, Dec 30)
    const broken = brokenPuzzles(game, puzzles, from).filter((p) => p.date !== "2027-01-10");
    expect(broken).toEqual([]);
  });
});
