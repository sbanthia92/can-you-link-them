/**
 * Small API-Football (api-sports.io v3) client for GitHub Actions.
 * - Key comes from the API_FOOTBALL_KEY env var (a repo secret), never stored.
 * - Every answer is cached on disk, so a stopped run resumes for free.
 *   The cache holds raw API-Football data: it lives in the Actions cache only
 *   and is never committed (the repo is public and their terms forbid sharing it).
 * - Stays under the plan's per-minute limit and stops at a call budget.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

const BASE = process.env.AF_BASE ?? "https://v3.football.api-sports.io";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class BudgetSpent extends Error {
  constructor(public calls: number) {
    super(`call budget of ${calls} spent; run again to continue`);
  }
}

export interface Envelope<T> {
  errors: unknown;
  results: number;
  paging?: { current: number; total: number };
  response: T[];
}

export class ApiFootball {
  calls = 0;
  cached = 0;
  private last = 0;

  constructor(
    private key: string,
    private cacheDir: string,
    private maxCalls: number,
    /** Milliseconds between calls; 150 ms = 400 a minute (Ultra allows 450). */
    private gapMs = 150,
  ) {
    mkdirSync(cacheDir, { recursive: true });
  }

  static fromEnv(cacheDir: string): ApiFootball {
    const key = process.env.API_FOOTBALL_KEY;
    if (!key) throw new Error("API_FOOTBALL_KEY is not set (add it as a repo secret)");
    const max = Number(process.env.AF_MAX_CALLS ?? 70000);
    const gap = Number(process.env.AF_GAP_MS ?? 150);
    return new ApiFootball(key, cacheDir, max, gap);
  }

  private file(path: string, params: Record<string, string | number>): string {
    const q = new URLSearchParams(
      Object.entries(params)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]): [string, string] => [k, String(v)]),
    ).toString();
    const h = createHash("sha1").update(`${path}?${q}`).digest("hex");
    return join(this.cacheDir, h.slice(0, 2), `${h}.json.gz`);
  }

  /** GET one page. Cached answers cost nothing; fresh = ask again (for data that still changes). */
  async get<T>(
    path: string,
    params: Record<string, string | number>,
    fresh = false,
  ): Promise<Envelope<T>> {
    const f = this.file(path, params);
    if (!fresh && existsSync(f)) {
      this.cached++;
      return JSON.parse(gunzipSync(readFileSync(f)).toString()) as Envelope<T>;
    }
    const url = `${BASE}${path}?${new URLSearchParams(Object.entries(params).map(([k, v]): [string, string] => [k, String(v)]))}`;
    for (let attempt = 0; attempt < 6; attempt++) {
      if (this.calls >= this.maxCalls) throw new BudgetSpent(this.maxCalls);
      const wait = this.last + this.gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now();
      this.calls++;
      const res = await fetch(url, { headers: { "x-apisports-key": this.key } });
      if (res.status === 429 || res.status >= 500) {
        const s = 15 * 2 ** attempt;
        console.warn(`HTTP ${res.status} on ${path}; waiting ${s}s`);
        await sleep(s * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
      const body = (await res.json()) as Envelope<T>;
      const errs = errorText(body.errors);
      if (errs) {
        if (
          /rate|too many|limit/i.test(errs) &&
          !/day|daily|request limit for the day/i.test(errs)
        ) {
          const s = 15 * 2 ** attempt;
          console.warn(`API says "${errs}"; waiting ${s}s`);
          await sleep(s * 1000);
          continue;
        }
        throw new Error(`API error on ${url}: ${errs}`);
      }
      mkdirSync(join(f, ".."), { recursive: true });
      writeFileSync(f, gzipSync(JSON.stringify(body)));
      return body;
    }
    throw new Error(`gave up on ${url}`);
  }

  /** GET every page of a paged endpoint. */
  async getAll<T>(
    path: string,
    params: Record<string, string | number>,
    fresh = false,
  ): Promise<T[]> {
    const first = await this.get<T>(path, params, fresh);
    const out = [...first.response];
    const total = first.paging?.total ?? 1;
    for (let page = 2; page <= total; page++)
      out.push(...(await this.get<T>(path, { ...params, page }, fresh)).response);
    return out;
  }
}

/** API-Football returns errors as [] or as an object of messages. */
export function errorText(errors: unknown): string {
  if (!errors) return "";
  if (Array.isArray(errors)) return errors.map(String).join("; ");
  if (typeof errors === "object")
    return Object.values(errors as Record<string, unknown>)
      .map(String)
      .join("; ");
  return String(errors);
}
