/** Minimal Wikidata SPARQL client with retries. Used only in GitHub Actions. */

export const ENDPOINT = "https://query.wikidata.org/sparql";
const USER_AGENT = "football-puzzle-data-pipeline/0.1 (open-source, CC0 data use)";

export type Binding = Record<string, { type: string; value: string } | undefined>;

/** "http://www.wikidata.org/entity/Q123" → "Q123". Other values pass through. */
export function entityId(uri: string): string {
  const i = uri.lastIndexOf("/entity/");
  return i >= 0 ? uri.slice(i + "/entity/".length) : uri;
}

/** String value of a binding, or undefined if absent or empty. */
export function val(b: Binding, key: string): string | undefined {
  const v = b[key]?.value;
  return v === undefined || v === "" ? undefined : v;
}

/** Split a "|"-joined GROUP_CONCAT value into a list. */
export function list(b: Binding, key: string): string[] {
  const v = val(b, key);
  return v ? v.split("|").filter(Boolean) : [];
}

class FatalQueryError extends Error {}

/** True for a plain Wikidata item id like "Q42" (not unknown-value or blank nodes). */
export function isItemId(id: string): boolean {
  return /^Q\d+$/.test(id);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runQuery(query: string, attempts = 5): Promise<Binding[]> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/sparql-results+json",
          "User-Agent": USER_AGENT,
        },
        body: new URLSearchParams({ query }).toString(),
      });
      if (res.status === 429 || res.status >= 500) {
        const wait = Number(res.headers.get("retry-after")) || 5 * 2 ** i;
        throw new Error(`HTTP ${res.status}, retry in ${wait}s`, { cause: wait });
      }
      if (!res.ok) {
        // Client errors (bad query) won't succeed on retry: fail at once with the server's reason.
        const text = await res.text();
        throw new FatalQueryError(`HTTP ${res.status}: ${text.slice(-500)}`);
      }
      const json = (await res.json()) as { results: { bindings: Binding[] } };
      return json.results.bindings;
    } catch (e) {
      if (e instanceof FatalQueryError) throw e;
      lastError = e;
      const wait =
        typeof (e as Error).cause === "number" ? ((e as Error).cause as number) : 5 * 2 ** i;
      console.warn(`query failed (attempt ${i + 1}/${attempts}): ${(e as Error).message}`);
      await sleep(wait * 1000);
    }
  }
  throw lastError;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
