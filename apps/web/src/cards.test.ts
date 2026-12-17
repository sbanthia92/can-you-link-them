import { describe, expect, it } from "vitest";
import { newGame, type Game, type Submission } from "@cylt/engine";
import { brokenPlayers, cardState } from "./cards";

const link = { club: "C", season: 2010 };
const sub = (chain: string[], ok: boolean[]): Submission => ({
  chain,
  links: ok.map((good, k) => ({ from: chain[k]!, to: chain[k + 1]!, link: good ? link : null })),
  ok: ok.every(Boolean),
});

describe("brokenPlayers", () => {
  it("keeps players joined to the start by proven links", () => {
    expect(brokenPlayers(sub(["S", "A", "B", "E"], [true, false, false]))).toEqual(["B"]);
  });
  it("keeps players joined to the end too", () => {
    expect(brokenPlayers(sub(["S", "A", "B", "C", "E"], [false, false, true, true]))).toEqual([
      "A",
    ]);
  });
  it("keeps both sides of a single broken link in the middle", () => {
    expect(brokenPlayers(sub(["S", "A", "B", "E"], [true, false, true]))).toEqual([]);
  });
  it("clears everyone when nothing links", () => {
    expect(brokenPlayers(sub(["S", "A", "B", "E"], [false, false, false]))).toEqual(["A", "B"]);
  });
});

describe("cardState", () => {
  const g = newGame({ number: 1, date: "2027-01-01", start: "S", end: "E" });
  it("has no cards at the start", () => expect(cardState(g)).toBe("none"));
  it("is booked after one wrong submit", () =>
    expect(cardState({ ...g, lifelineUsed: true })).toBe("booked"));
  it("is sent off after losing on a second wrong submit", () =>
    expect(cardState({ ...g, lifelineUsed: true, status: "lost" } as Game)).toBe("off"));
  it("is not sent off after giving up", () =>
    expect(cardState({ ...g, status: "lost", gaveUp: true } as Game)).toBe("none"));
});
