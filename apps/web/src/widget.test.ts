import { describe, expect, it } from "vitest";
import { addDays, widgetData } from "./widget";

describe("addDays", () => {
  it("moves across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("widgetData", () => {
  it("gives the streak, today's stars and the last 7 days", () => {
    const d = widgetData({ 3: 3, 4: 0, 5: 2, 6: 3, 7: 1 }, { number: 7, date: "2026-12-20" });
    expect(d.date).toBe("2026-12-20");
    expect(d.streak).toBe(3);
    expect(d.best).toBe(3);
    expect(d.today).toBe(1);
    expect(d.days).toEqual([
      { date: "2026-12-14", stars: null },
      { date: "2026-12-15", stars: null },
      { date: "2026-12-16", stars: 3 },
      { date: "2026-12-17", stars: 0 },
      { date: "2026-12-18", stars: 2 },
      { date: "2026-12-19", stars: 3 },
      { date: "2026-12-20", stars: 1 },
    ]);
  });

  it("keeps yesterday's streak while today is unplayed", () => {
    const d = widgetData({ 5: 3, 6: 2 }, { number: 7, date: "2026-12-20" });
    expect(d.today).toBeNull();
    expect(d.streak).toBe(2);
  });

  it("carries today's share line only once today is played", () => {
    expect(widgetData({ 7: 3 }, { number: 7, date: "2026-12-20" }, "⭐⭐⭐ 🎯").line).toBe(
      "⭐⭐⭐ 🎯",
    );
    expect(widgetData({ 6: 3 }, { number: 7, date: "2026-12-20" }, "⭐⭐⭐ 🎯").line).toBeNull();
    expect(widgetData({ 7: 2 }, { number: 7, date: "2026-12-20" }).line).toBeNull();
  });

  it("is empty for a new player", () => {
    const d = widgetData({}, { number: 1, date: "2026-12-14" });
    expect(d).toMatchObject({ streak: 0, best: 0, today: null });
    expect(d.days.every((x) => x.stars === null)).toBe(true);
  });
});
