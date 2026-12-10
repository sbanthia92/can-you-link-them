import { describe, expect, it } from "vitest";
import type { Span } from "./dates";
import { DAY, MONTH, YEAR, dateRange, isSure, overlap, overlapYears, yearOf } from "./dates";

const span = (s: string, sp: number, e: string, ep: number): Span => {
  const a = dateRange(s, sp)!;
  const b = dateRange(e, ep)!;
  return { startLo: a[0], startHi: a[1], endLo: b[0], endHi: b[1], precision: Math.min(sp, ep) };
};

describe("dateRange", () => {
  it("widens by precision", () => {
    const [lo, hi] = dateRange("2015-01-01", YEAR)!;
    expect(yearOf(lo)).toBe(2015);
    expect(hi - lo).toBe(364);
    const [mlo, mhi] = dateRange("2016-02-01", MONTH)!;
    expect(mhi - mlo).toBe(28); // leap year February
    const [dlo, dhi] = dateRange("2016-02-10", DAY)!;
    expect(dlo).toBe(dhi);
  });

  it("rejects decade precision and bad dates", () => {
    expect(dateRange("2010-01-01", 8)).toBeNull();
    expect(dateRange("bad", DAY)).toBeNull();
  });
});

describe("overlap", () => {
  it("certain when exact dates overlap", () => {
    const a = span("2010-07-01", DAY, "2014-06-30", DAY);
    const b = span("2012-08-01", DAY, "2016-06-30", DAY);
    expect(overlap(a, b)).toBe("certain");
    expect(isSure(a, b, "day")).toBe(true);
    expect(overlapYears(a, b)).toEqual([2012, 2014]);
  });

  it("possible when only the same year is shared", () => {
    const a = span("2010-01-01", YEAR, "2012-01-01", YEAR);
    const b = span("2012-01-01", YEAR, "2014-01-01", YEAR);
    expect(overlap(a, b)).toBe("possible");
    expect(isSure(a, b, "certain")).toBe(false);
  });

  it("year-only dates can still be certain under the certain rule", () => {
    const a = span("2010-01-01", YEAR, "2015-01-01", YEAR);
    const b = span("2012-01-01", YEAR, "2013-01-01", YEAR);
    expect(overlap(a, b)).toBe("certain");
    expect(isSure(a, b, "certain")).toBe(true);
    expect(isSure(a, b, "month")).toBe(false);
    expect(isSure(a, b, "day")).toBe(false);
  });

  it("none when apart", () => {
    const a = span("2001-07-01", DAY, "2003-06-30", DAY);
    const b = span("2004-07-01", DAY, "2006-06-30", DAY);
    expect(overlap(a, b)).toBe("none");
  });
});
