/** Decide one-year (touch) pairs from saved season-page transfers and the hand review. */
import type { SeasonPage } from "./fetch/seasons";
import type { KnownDate, TouchPair, WikiStint } from "./pairs";
import type { Review } from "./reviewed";
import { withReview } from "./reviewed";
import type { CheckResult, PlayerTransfers } from "./seasons";
import { bestResult, checkTouch } from "./seasons";
import { mergeTransfers } from "./wikidata-dates";

/** player|club → dated transfers from every season page of that club. */
export function transfersByPlayerClub(seasons: SeasonPage[]): Map<string, PlayerTransfers> {
  const out = new Map<string, PlayerTransfers>();
  for (const page of seasons) {
    for (const r of page.rows) {
      if (!r.date) continue;
      const key = `${r.player}|${page.clubQid}`;
      const t = out.get(key) ?? { in: [], out: [] };
      const list: KnownDate[] = t[r.dir];
      if (!list.some((d) => d.date === r.date!.date)) list.push(r.date);
      out.set(key, t);
    }
  }
  return out;
}

/**
 * Returns a decider: season-page dates first, then a confirmed hand review.
 * A loan elsewhere covering the year blocks proof (see checkTouch).
 */
export function touchDecider(
  stints: WikiStint[],
  seasons: SeasonPage[],
  reviews: Map<string, Review>,
  nowYear: number,
  extraDates?: Map<string, PlayerTransfers>,
): (key: string, touches: TouchPair[]) => CheckResult {
  const transfers = extraDates
    ? mergeTransfers(transfersByPlayerClub(seasons), extraDates)
    : transfersByPlayerClub(seasons);
  const loansBy = new Map<string, WikiStint[]>();
  for (const s of stints) if (s.loan) loansBy.set(s.player, [...(loansBy.get(s.player) ?? []), s]);
  const away = (p: string, club: string, year: number) =>
    (loansBy.get(p) ?? []).some(
      (l) => l.clubQid !== club && l.startYear <= year && (l.endYear ?? nowYear) >= year,
    );
  return (key, list) => {
    const results = list.map((t) =>
      checkTouch(
        t,
        {
          a: transfers.get(`${t.a.player}|${t.a.clubQid}`),
          b: transfers.get(`${t.b.player}|${t.b.clubQid}`),
        },
        nowYear,
        { a: away(t.a.player, t.a.clubQid, t.year), b: away(t.b.player, t.b.clubQid, t.year) },
      ),
    );
    return withReview(bestResult(results), reviews.get(key));
  };
}
