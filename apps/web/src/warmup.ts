/**
 * The warm-up: a practice round shown once, on a player's first visit, before
 * today's puzzle. Same rules, hint and lifeline, but it is never saved, counted
 * in stats or streaks, or sent to the play counter.
 */
import type { Puzzle } from "@cylt/engine";

export const WARMUP_DONE = "fsl:warmup-done";

/** Ryan Giggs to Jude Bellingham: two famous names, an easy 2-player link (Ronaldo, Modrić). */
export const WARMUP: Puzzle = { number: 0, date: "warm-up", start: "Q10524", end: "Q66241169" };

/** True for a first-time player: no warm-up yet, nothing played, no game today. */
export function needsWarmup(
  store: Pick<Storage, "getItem">,
  today: Puzzle,
  opts: { admin?: boolean; preview?: boolean } = {},
): boolean {
  if (opts.admin || opts.preview) return false;
  try {
    if (store.getItem(WARMUP_DONE)) return false;
    if (store.getItem(`cylt:game:${today.number}`)) return false;
    const results = store.getItem("fsl:results");
    if (results && results !== "{}") return false;
    return true;
  } catch {
    return false;
  }
}

export function finishWarmup(store: Pick<Storage, "setItem">): void {
  try {
    store.setItem(WARMUP_DONE, "1");
  } catch {
    // storage blocked: the warm-up may show again next visit
  }
}
