import { describe, expect, it } from "vitest";
import { dayLink, readAdmin } from "./admin";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("readAdmin", () => {
  it("is off by default", () => {
    expect(readAdmin("", memory())).toBe(false);
  });
  it("?admin=on turns it on and it stays on", () => {
    const s = memory();
    expect(readAdmin("?admin=on", s)).toBe(true);
    expect(readAdmin("", s)).toBe(true);
  });
  it("?admin=off turns it off", () => {
    const s = memory();
    readAdmin("?admin=on", s);
    expect(readAdmin("?admin=off", s)).toBe(false);
    expect(readAdmin("", s)).toBe(false);
  });
  it("other values change nothing", () => {
    expect(readAdmin("?admin=yes", memory())).toBe(false);
  });
  it("works when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("no");
      },
      setItem: () => {
        throw new Error("no");
      },
      removeItem: () => {
        throw new Error("no");
      },
    };
    expect(readAdmin("?admin=on", blocked)).toBe(true);
    expect(readAdmin("", blocked)).toBe(false);
  });
});

describe("dayLink", () => {
  it("sets the date and drops the admin switch", () => {
    expect(dayLink("2027-01-02", "?admin=on&date=2027-01-01")).toBe("?date=2027-01-02");
    expect(dayLink("2027-01-02", "")).toBe("?date=2027-01-02");
  });
});
