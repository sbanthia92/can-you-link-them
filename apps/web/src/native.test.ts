// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { buzz, isApp, memoryStore, nativeShare, openStore, setReminder } from "./native";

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
