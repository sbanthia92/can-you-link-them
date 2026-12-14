/**
 * Admin mode, for testing: play any puzzle again, and jump between days.
 * `?admin=on` turns it on for this browser, `?admin=off` turns it off.
 * It is not a security feature: it only lets this browser replay puzzles.
 */
const KEY = "fsl:admin";

export function readAdmin(
  query: string,
  store: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): boolean {
  const asked = new URLSearchParams(query).get("admin");
  try {
    if (asked === "on") store.setItem(KEY, "1");
    if (asked === "off") store.removeItem(KEY);
    return store.getItem(KEY) === "1";
  } catch {
    return asked === "on";
  }
}

/** A link to another puzzle's day, keeping the rest of the address. */
export function dayLink(date: string, query: string): string {
  const q = new URLSearchParams(query);
  q.delete("admin");
  q.set("date", date);
  return `?${q.toString()}`;
}
