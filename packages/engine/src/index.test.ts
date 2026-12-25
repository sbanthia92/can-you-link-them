import { describe, expect, it } from "vitest";
import * as engine from "./index";

describe("engine", () => {
  it("exports the public API", () => {
    for (const name of [
      "loadPack",
      "search",
      "checkLink",
      "shortestPath",
      "dailyPuzzle",
      "newGame",
      "applyMove",
      "undo",
      "giveUp",
      "getHint",
      "score",
      "shareText",
      "bestAnswer",
      "seasonsLabel",
    ])
      expect(typeof (engine as Record<string, unknown>)[name]).toBe("function");
    expect(engine.ENGINE_VERSION).toBe("0.5.0");
  });
});
