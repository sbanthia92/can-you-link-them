/**
 * Hand-reviewed verdicts for one-year pairs (pipeline/review/one-year-pairs.csv).
 * A reviewed, confirmed verdict overrides the season-page check; anything
 * marked unconfirmed stays unproven. Pure functions.
 */
import { pairKey } from "./pairs";
import type { CheckResult } from "./seasons";

export interface Review {
  teammates: boolean;
  confirmed: boolean;
  note: string;
}

/** Minimal CSV parser: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endField = () => {
    row.push(field);
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      endField();
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endField();
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field || row.length) {
    endField();
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f !== ""));
}

/** Review file → verdict per player pair. Fails on a bad Y/N or a duplicate pair. */
export function parseReviews(text: string): Map<string, Review> {
  const [head, ...rows] = parseCsv(text);
  const col = (name: string) => {
    const i = head!.indexOf(name);
    if (i < 0) throw new Error(`review file: missing column ${name}`);
    return i;
  };
  const [a, b, t, c, n] = ["player_a", "player_b", "teammates", "confirmed", "note"].map(col);
  const out = new Map<string, Review>();
  for (const r of rows) {
    const key = pairKey(r[a!]!, r[b!]!);
    const verdict = r[t!]!.trim().toUpperCase();
    if (verdict !== "Y" && verdict !== "N") throw new Error(`review file: bad verdict for ${key}`);
    if (out.has(key)) throw new Error(`review file: duplicate pair ${key}`);
    out.set(key, {
      teammates: verdict === "Y",
      confirmed: r[c!]!.trim().toLowerCase() === "yes",
      note: r[n!] ?? "",
    });
  }
  return out;
}

/**
 * Final status of a one-year pair. Proof from dates always stands. Otherwise a
 * confirmed review decides; an unconfirmed one leaves the pair unproven.
 */
export function withReview(checked: CheckResult, review: Review | undefined): CheckResult {
  if (checked !== "unproven" || !review?.confirmed) return checked;
  return review.teammates ? "proven" : "none";
}
