import { describe, expect, it } from "vitest";
import { releaseDay, RELEASES, unseenNews, type Release } from "./releases";

const big = (version: string): Release => ({
  version,
  notes: ["x"],
  popup: { title: "t", text: "x" },
});
const small = (version: string): Release => ({ version, notes: ["x"] });

describe("releases", () => {
  it("lists each version once, newest first, with notes", () => {
    const versions = RELEASES.map((r) => r.version);
    const sorted = [...new Set(versions)].sort((a, b) =>
      b.localeCompare(a, "en", { numeric: true }),
    );
    expect(versions).toEqual(sorted);
    expect(RELEASES.every((r) => r.notes.length > 0)).toBe(true);
  });

  it("has a date on every version but the newest", () => {
    for (const r of RELEASES.slice(1)) expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(releaseDay("2026-12-23")).toBe("Dec 23, 2026");
  });

  it("shows big news once, and never for a small fix", () => {
    expect(unseenNews("1.4", [big("1.5"), small("1.4")])?.version).toBe("1.5");
    expect(unseenNews("1.5", [big("1.5"), small("1.4")])).toBeNull();
    expect(unseenNews("1.5", [small("1.5.1"), big("1.5")])).toBeNull();
    // Someone who skipped 1.5 still gets its news from 1.5.1.
    expect(unseenNews(null, [small("1.5.1"), big("1.5")])?.version).toBe("1.5");
    expect(unseenNews(null, [small("1.0")])).toBeNull();
  });
});
