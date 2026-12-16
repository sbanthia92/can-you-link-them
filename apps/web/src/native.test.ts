// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  buzz,
  isApp,
  memoryStore,
  mergeSaved,
  oldGameKeys,
  updateWidget,
  nativeShare,
  openStore,
  reminderTimes,
  setReminder,
} from "./native";

describe("memoryStore", () => {
  it("reads from memory and writes through", () => {
    const write = vi.fn();
    const s = memoryStore({ "fsl:a": "1" }, write);
    expect(s.getItem("fsl:a")).toBe("1");
    s.setItem("fsl:b", "2");
    expect(s.getItem("fsl:b")).toBe("2");
    expect(write).toHaveBeenCalledWith("fsl:b", "2");
    s.removeItem("fsl:a");
    expect(s.getItem("fsl:a")).toBeNull();
    expect(write).toHaveBeenCalledWith("fsl:a", null);
  });
});

describe("on the website", () => {
  it("is not the app, and the native calls fall back", async () => {
    expect(isApp()).toBe(false);
    expect(await openStore()).toBe(localStorage);
    expect(await nativeShare("x")).toBeNull();
    expect(await setReminder(true)).toBe(false);
    expect(() => buzz("won")).not.toThrow();
  });
});

describe("reminderTimes", () => {
  const hm = (d: Date) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${d.getMinutes()}`;
  it("starts today at 9 AM when not played and it is early", () => {
    const t = reminderTimes(new Date(2026, 11, 15, 6, 30), false, 3);
    expect(t.map(hm)).toEqual(["12/15 9:0", "12/16 9:0", "12/17 9:0"]);
  });
  it("skips today once played", () => {
    const t = reminderTimes(new Date(2026, 11, 15, 6, 30), true, 2);
    expect(t.map(hm)).toEqual(["12/16 9:0", "12/17 9:0"]);
  });
  it("skips today after 9 AM, across a month end", () => {
    const t = reminderTimes(new Date(2026, 11, 31, 10, 0), false, 2);
    expect(t.map(hm)).toEqual(["1/1 9:0", "1/2 9:0"]);
  });
});

describe("mergeSaved (iCloud sync)", () => {
  const game = (status: string) => JSON.stringify({ status });
  it("combines results from both, this phone winning a clash", () => {
    const out = mergeSaved(
      { "fsl:results": JSON.stringify({ 1: 3, 2: 0 }) },
      { "fsl:results": JSON.stringify({ 2: 2, 3: 1 }) },
    );
    expect(JSON.parse(out["fsl:results"]!)).toEqual({ 1: 3, 2: 0, 3: 1 });
  });
  it("takes what only iCloud has, like a new phone after a reinstall", () => {
    const out = mergeSaved(
      {},
      { "fsl:results": '{"5":3}', "fsl:help-seen": "1", "cylt:game:5": game("won") },
    );
    expect(out).toEqual({
      "fsl:results": '{"5":3}',
      "fsl:help-seen": "1",
      "cylt:game:5": game("won"),
    });
  });
  it("prefers a finished game over one still being played", () => {
    expect(
      mergeSaved({ "cylt:game:5": game("playing") }, { "cylt:game:5": game("won") })["cylt:game:5"],
    ).toBe(game("won"));
    expect(
      mergeSaved({ "cylt:game:5": game("lost") }, { "cylt:game:5": game("playing") })[
        "cylt:game:5"
      ],
    ).toBe(game("lost"));
  });
  it("ignores keys that aren't the game's", () => {
    expect(mergeSaved({}, { other: "x" })).toEqual({});
  });
  it("ignores broken iCloud results", () => {
    expect(mergeSaved({ "fsl:results": '{"1":3}' }, { "fsl:results": "oops" })).toEqual({
      "fsl:results": '{"1":3}',
    });
  });
});

describe("oldGameKeys", () => {
  it("keeps the newest games and lists the rest", () => {
    const keys = ["fsl:results", ...Array.from({ length: 10 }, (_, i) => `cylt:game:${i + 1}`)];
    expect(oldGameKeys(keys, 7).sort()).toEqual(["cylt:game:1", "cylt:game:2", "cylt:game:3"]);
  });
});

describe("updateWidget", () => {
  it("does nothing on the website", async () => {
    await expect(
      updateWidget({ date: "2026-12-20", streak: 1, best: 1, today: 3, line: "⭐⭐⭐", days: [] }),
    ).resolves.toBeUndefined();
  });
});
