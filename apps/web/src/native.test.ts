// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  buzz,
  isApp,
  memoryStore,
  nativeShare,
  openStore,
  registration,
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

describe("push registration", () => {
  it("sends the token, minutes ahead of UTC and the day played", () => {
    const now = new Date(2026, 11, 16, 10, 0);
    const r = registration("ab", now, true);
    expect(r).toEqual({ token: "ab", offset: -now.getTimezoneOffset(), played: "2026-12-16" });
    expect(registration("ab", now, false).played).toBeNull();
  });
});
