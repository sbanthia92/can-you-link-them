/**
 * What the iPhone Home Screen widget shows: the streak, today's result, and
 * the last 7 days. The app saves it for the widget each time it opens and
 * after each game; the widget rolls it over by itself at midnight.
 */
import type { Puzzle } from "@cylt/engine";
import { computeStats, type Results } from "./stats";

export interface WidgetDay {
  /** YYYY-MM-DD */
  date: string;
  /** Stars for a win (1-3), 0 for a loss, null if not played. */
  stars: number | null;
}

export interface WidgetData {
  /** The day this was written for (today's puzzle date). */
  date: string;
  streak: number;
  best: number;
  /** Today's stars (0 = lost), or null if today isn't played yet. */
  today: number | null;
  /** Today's result as in the share text (e.g. "⭐⭐⭐ 🎯"), or null if not played. */
  line: string | null;
  /** The last 7 days, oldest first, ending today. */
  days: WidgetDay[];
}

/** The date `days` days after `date` (both YYYY-MM-DD, local calendar). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Builds the widget's data from the saved results, for today's puzzle. */
export function widgetData(
  results: Results,
  today: Pick<Puzzle, "number" | "date">,
  line: string | null = null,
): WidgetData {
  const stats = computeStats(results, today.number);
  const days: WidgetDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const n = today.number - i;
    const stars = results[n];
    days.push({ date: addDays(today.date, -i), stars: stars === undefined ? null : stars });
  }
  const t = results[today.number];
  return {
    date: today.date,
    streak: stats.current,
    best: stats.best,
    today: t === undefined ? null : t,
    line: t === undefined ? null : line,
    days,
  };
}
