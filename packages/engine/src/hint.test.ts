import { describe, expect, it } from "vitest";
import { pack, puzzle } from "./fixture.test-util";
import { findHint } from "./hint";

const hint = (...slots: (string | null)[]) => findHint(pack, puzzle, slots);

describe("findHint", () => {
  it("follows the shortest answer when nothing is picked", () => {
    expect(hint(null, null, null)).toEqual({
      slot: 0,
      with: "S",
      link: { club: "Milan", season: 2010 },
      keep: [null, null, null],
      drop: [],
      skip: null,
    });
  });
  it("goes on from Player 1, even off the shortest route", () => {
    expect(hint("A1", null, null)).toMatchObject({
      slot: 1,
      with: "A1",
      link: { club: "Juventus", season: 2012 },
      keep: ["A1", null, null],
      drop: [],
    });
  });
  it("finds a Player 1 for Player 2", () => {
    expect(hint(null, "C2", null)).toMatchObject({
      slot: 0,
      with: "S",
      link: { club: "Milan" },
      keep: [null, "C2", null],
      skip: null,
    });
  });
  it("finds a Player 3 when Player 2 is next to the start: Player 1 can stay empty", () => {
    expect(hint(null, "X", null)).toMatchObject({
      slot: 2,
      with: "X",
      keep: [null, "X", null],
      skip: 0,
    });
  });
  it("leaves Player 2 empty when Player 3 needs only one before", () => {
    expect(hint(null, null, "C2")).toMatchObject({
      slot: 0,
      keep: [null, null, "C2"],
      skip: 1,
    });
  });
  it("finds the last player when Player 1 and 2 are right", () => {
    expect(hint("A2", "M2", null)).toMatchObject({
      slot: 2,
      with: "M2",
      link: { club: "Ajax", season: 2016 },
      keep: ["A2", "M2", null],
      drop: [],
    });
  });
  it("finds the player missing between two picks side by side", () => {
    // S-A1 and C1-E are links, A1-C1 is not: M1 goes between, C1 moves along.
    expect(hint("A1", "C1", null)).toMatchObject({
      slot: 1,
      with: "A1",
      link: { club: "Juventus" },
      keep: ["A1", null, "C1"],
      drop: [],
    });
  });
  it("moves a pick that only works further along", () => {
    expect(hint("C2", null, null)).toMatchObject({
      slot: 0,
      with: "S",
      keep: [null, "C2", null],
      drop: [],
    });
  });
  it("drops the pick that doesn't fit and builds on the other", () => {
    expect(hint("A1", "M2", null)).toMatchObject({
      slot: 1,
      with: "A1",
      keep: ["A1", null, null],
      drop: ["M2"],
    });
  });
  it("drops one of three wrong picks", () => {
    expect(hint("A1", "M2", "C1")).toMatchObject({
      slot: 1,
      keep: ["A1", null, "C1"],
      drop: ["M2"],
    });
  });
  it("starts again when no pick can work", () => {
    expect(hint("L", null, null)).toMatchObject({
      slot: 0,
      with: "S",
      link: { club: "Milan" },
      keep: [null, null, null],
      drop: ["L"],
    });
  });
  it("is null when the puzzle has no answer", () => {
    expect(findHint(pack, { ...puzzle, end: "L" }, [null, null, null])).toBeNull();
    expect(findHint(pack, { ...puzzle, end: "L" }, ["A1", null, null])).toBeNull();
  });
});
