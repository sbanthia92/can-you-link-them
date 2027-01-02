import { describe, expect, it } from "vitest";
import { fillServiceWorker, precacheList } from "./precache";

describe("precacheList", () => {
  it("keeps the page, data and built files, and skips maps and the worker", () => {
    const list = precacheList(
      [
        "assets/index-abc.js",
        "assets/index-abc.js.map",
        "assets/inter-latin-400.woff2",
        "sw.js",
        "assets/index-def.css",
      ],
      "pack-3.json",
    );
    expect(list).toContain("./");
    expect(list).toContain("./data/pack-3.json");
    expect(list).toContain("./data/puzzles.json");
    expect(list).toContain("./data/numbers.json");
    expect(list).toContain("./assets/index-abc.js");
    expect(list).toContain("./assets/index-def.css");
    expect(list).toContain("./assets/inter-latin-400.woff2");
    expect(list).not.toContain("./assets/index-abc.js.map");
    expect(list).not.toContain("./sw.js");
  });
});

describe("fillServiceWorker", () => {
  it("fills in the build id and file list", () => {
    const out = fillServiceWorker('const B = "__BUILD__"; const P = /* PRECACHE */ [];', "abc", [
      "./",
    ]);
    expect(out).toContain('const B = "abc"');
    expect(out).toContain('"./"');
    expect(out).not.toContain("__");
    expect(out).not.toContain("/* PRECACHE */");
  });
  it("fails the build when the template lost a placeholder", () => {
    expect(() => fillServiceWorker("const P = [];", "abc", [])).toThrow();
  });
});
