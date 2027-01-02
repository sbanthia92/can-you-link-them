import { readFileSync } from "node:fs";
import { buildSquadPack, checkLink, loadPack, type Pack } from "@cylt/engine";
import { describe, expect, it } from "vitest";
import { pack, recordingCanvas } from "../fixture.test-util";
import { careerOf, planCheck, sharedSpans } from "./careers";
import { rowHeight } from "./check";
import { planShow, type Ending } from "./Show";

const asked = (p: Pack, ...ids: string[]) =>
  ids.slice(1).map((to, k) => ({ from: ids[k]!, to, link: checkLink(p, ids[k]!, to) }));
const squad = (club: string, season: number, ...players: string[]) => ({ club, season, players });
/** Z was at every club, because a player without any teammate is left out of the data. */
const small = (...squads: ReturnType<typeof squad>[]) =>
  loadPack(
    buildSquadPack(
      { built: "2026-12-14", rule: "r", source: "s", version: 1 },
      ["X", "Y", "Z"].map((id, i) => ({ id, name: id, fame: 9 - i })),
      squads.map((q) => ({ ...q, players: [...q.players, "Z"] })),
    ),
  );

describe("careers", () => {
  it("joins seasons at a club, and starts a new stretch after a gap", () => {
    const p = small(squad("Roma", 2011, "X"), squad("Roma", 2012, "X"), squad("Roma", 2014, "X"));
    expect(careerOf(p, "X")).toEqual([
      { club: "Roma", span: [2011, 2013] },
      { club: "Roma", span: [2014, 2015] },
    ]);
    expect(careerOf(p, "Y")).toEqual([]);
    expect(careerOf(p, "nobody")).toEqual([]);
  });
  it("cuts a season at two clubs in half, the old club first", () => {
    const p = small(
      squad("Lyon", 2012, "X"),
      squad("Roma", 2011, "X"),
      squad("Roma", 2012, "X"),
      squad("Lyon", 2013, "X"),
    );
    expect(careerOf(p, "X")).toEqual([
      { club: "Roma", span: [2011, 2012.5] },
      { club: "Lyon", span: [2012.5, 2014] },
    ]);
  });
  it("finds every stretch they shared at the club, and no other club", () => {
    const [a, b] = [
      [{ club: "Roma", span: [2011, 2016] as [number, number] }],
      [
        { club: "Roma", span: [2010, 2012] as [number, number] },
        { club: "Lyon", span: [2012, 2014] as [number, number] },
        { club: "Roma", span: [2014, 2018] as [number, number] },
      ],
    ];
    expect(sharedSpans(a!, b!, "Roma")).toEqual([
      [2011, 2012],
      [2014, 2016],
    ]);
    expect(sharedSpans(a!, b!, "Lyon")).toEqual([]);
  });
});

describe("the check", () => {
  it("is over at the first broken link", () => {
    const { steps } = planCheck(pack, asked(pack, "S", "A", "M2", "E"));
    expect(steps.map((s) => s.link?.club)).toEqual(["Dortmund", undefined]);
  });
  it("still shows a season in which both changed clubs, one coming as the other left", () => {
    // X: Lyon then Roma. Y: Roma then Lille. In halves they would miss each other at Roma.
    const p = small(
      squad("Lyon", 2011, "X"),
      squad("Lyon", 2012, "X"),
      squad("Roma", 2011, "Y"),
      squad("Roma", 2012, "X", "Y"),
      squad("Lille", 2012, "Y"),
      squad("Lille", 2013, "Y"),
    );
    expect(planCheck(p, asked(p, "X", "Y")).steps[0]!.windows).toEqual([[2012, 2013]]);
  });
  it("makes the window fit: lower rows for a longer time together", () => {
    expect(rowHeight(600, [[2012, 2013]])).toBe(74);
    expect(rowHeight(600, [[2012, 2012.5]])).toBe(96);
    expect(rowHeight(600, [[2011, 2024]]) * 13).toBeCloseTo(600 - 70 - 56);
  });

  const data = (name: string) =>
    JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf8"));
  it("closes on only the club they shared, for the links of the 60 best-known players", () => {
    const real = loadPack(data(data("latest.json").file));
    const ids = real.players.slice(0, 60).map((p) => p.id);
    let links = 0;
    for (const a of ids)
      for (const b of ids) {
        const link = a < b && checkLink(real, a, b);
        if (!link) continue;
        links++;
        const step = planCheck(real, [{ from: a, to: b, link }]).steps[0]!;
        for (const season of link.seasons!)
          expect(step.windows.some(([x, y]) => x < season + 1 && y > season)).toBe(true);
        for (const [x, y] of step.windows)
          for (const career of step.careers)
            expect(career.filter((r) => r.span[0] < y && r.span[1] > x).map((r) => r.club)).toEqual(
              [link.club],
            );
      }
    expect(links).toBeGreaterThan(100);
  });
});

describe("the show", () => {
  const run = (ending: Ending, ...ids: string[]) => {
    const show = planShow(pack, ids.length ? asked(pack, ...ids) : [], ending, 2);
    const { context, words } = recordingCanvas();
    const stage = { c: context, w: 360, h: 480, fits: new Map() };
    for (let t = 0; t <= show.length; t += 0.05) show.draw(stage, t);
    return { show, words };
  };
  it("ends a win with a goal, within 20 seconds for 2 players", () => {
    const { show, words } = run("win", "S", "A", "M", "C");
    expect(words).toContain("Linked");
    expect(show.length).toBeLessThan(20);
    expect(show.cues.map((c) => c.kind)).toEqual(["tick", "tick", "tick", "won"]);
  });
  it("ends a broken link with the referee's card", () => {
    const { show, words } = run("yellow", "S", "A", "M2", "E");
    expect(words).toContain("Yellow card");
    expect(words).not.toContain("Linked");
    expect(show.cues.map((c) => c.kind)).toEqual(["tick", "wrong"]);
    expect(run("red", "S", "M2", "E").words).toContain("Red card");
  });
  it("gives up with a miss only", () => {
    expect(run("quit").words).toEqual(new Set(["No\u00a0goal", "You gave up"]));
  });
});
