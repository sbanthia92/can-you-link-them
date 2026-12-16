/**
 * The website's Cloudflare Worker. It serves the built site as static files,
 * plus one tiny endpoint: POST /api/count, a private tally of how each day's
 * puzzle went. It keeps totals per day only (played, won, stars, hint,
 * lifeline): nothing about who played, no IP address, no device id.
 * Read it in the Cloudflare dashboard: D1 > fiveasidelink-stats > Console:
 *   SELECT * FROM daily ORDER BY date DESC;
 */

/** The parts of Cloudflare's D1 database this Worker uses. */
export interface Db {
  prepare(sql: string): {
    bind(...values: unknown[]): { run(): Promise<unknown> };
    run(): Promise<unknown>;
  };
}

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  DB: Db;
}

/** One finished daily puzzle, as the game reports it. */
export interface Play {
  date: string;
  won: boolean;
  stars: number;
  hint: boolean;
  lifeline: boolean;
  shortest: boolean;
  app: boolean;
}

const SCHEMA =
  "CREATE TABLE IF NOT EXISTS daily (date TEXT NOT NULL, platform TEXT NOT NULL, " +
  "played INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, " +
  "stars3 INTEGER NOT NULL DEFAULT 0, stars2 INTEGER NOT NULL DEFAULT 0, stars1 INTEGER NOT NULL DEFAULT 0, " +
  "hint INTEGER NOT NULL DEFAULT 0, lifeline INTEGER NOT NULL DEFAULT 0, shortest INTEGER NOT NULL DEFAULT 0, " +
  "PRIMARY KEY (date, platform))";

/** Checks a report; null if anything is off. */
export function parsePlay(b: unknown): Play | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const bool = (v: unknown) => typeof v === "boolean";
  if (typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return null;
  if (typeof o.stars !== "number" || !Number.isInteger(o.stars) || o.stars < 0 || o.stars > 3)
    return null;
  if (![o.won, o.hint, o.lifeline, o.shortest, o.app].every(bool)) return null;
  if (!o.won && o.stars !== 0) return null;
  return {
    date: o.date,
    won: o.won as boolean,
    stars: o.stars,
    hint: o.hint as boolean,
    lifeline: o.lifeline as boolean,
    shortest: o.shortest as boolean,
    app: o.app as boolean,
  };
}

/** The app runs at capacitor://localhost, so the endpoint allows any origin. */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

export async function handleApi(req: Request, env: Env): Promise<Response | null> {
  const { pathname } = new URL(req.url);
  if (pathname !== "/api/count") return null;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: CORS });
  const play = parsePlay(await req.json().catch(() => null));
  if (!play) return new Response(null, { status: 400, headers: CORS });
  const n = (b: boolean) => (b ? 1 : 0);
  await env.DB.prepare(SCHEMA).run();
  await env.DB.prepare(
    "INSERT INTO daily (date, platform, played, won, stars3, stars2, stars1, hint, lifeline, shortest) " +
      "VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT(date, platform) DO UPDATE SET " +
      "played = played + 1, won = won + ?3, stars3 = stars3 + ?4, stars2 = stars2 + ?5, " +
      "stars1 = stars1 + ?6, hint = hint + ?7, lifeline = lifeline + ?8, shortest = shortest + ?9",
  )
    .bind(
      play.date,
      play.app ? "app" : "web",
      n(play.won),
      n(play.stars === 3),
      n(play.stars === 2),
      n(play.stars === 1),
      n(play.hint),
      n(play.lifeline),
      n(play.shortest),
    )
    .run();
  return new Response(null, { status: 204, headers: CORS });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return (await handleApi(req, env)) ?? env.ASSETS.fetch(req);
  },
};
