import { describe, expect, it } from "vitest";
import { finishWarmup, needsWarmup, WARMUP, WARMUP_DONE } from "./warmup";

const today = { number: 3, date: "2026-12-16", start: "a", end: "b" };
const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("warm-up", () => {
  it("shows for a first-time player only", () => {
    expect(needsWarmup(mem(), today)).toBe(true);
    expect(needsWarmup(mem({ [WARMUP_DONE]: "1" }), today)).toBe(false);
    expect(needsWarmup(mem({ "fsl:results": '{"1":3}' }), today)).toBe(false);
    expect(needsWarmup(mem({ "cylt:game:3": "{}" }), today)).toBe(false);
  });
  it("never shows in admin or preview", () => {
    expect(needsWarmup(mem(), today, { admin: true })).toBe(false);
    expect(needsWarmup(mem(), today, { preview: true })).toBe(false);
  });
  it("is remembered once done", () => {
    const s = mem();
    finishWarmup(s);
    expect(needsWarmup(s, today)).toBe(false);
  });
  it("is a real puzzle id pair, not a daily puzzle", () => {
    expect(WARMUP.number).toBe(0);
    expect(WARMUP.start).not.toBe(WARMUP.end);
  });
});
