/**
 * The website's Cloudflare Worker. It serves the built site as static files,
 * and keeps the list of iPhones that turned on the daily push reminder.
 *
 * - POST /api/push/register {token, offset, played}: save or update a phone.
 *   offset = minutes ahead of UTC; played = local date of the last finished
 *   puzzle (YYYY-MM-DD) or null.
 * - POST /api/push/remove {token}: forget a phone (reminder turned off).
 * - GET  /api/push/due: phones to remind now (sender only, needs PUSH_SECRET).
 * - POST /api/push/sent {sent, bad}: mark reminded; drop dead tokens (sender only).
 *
 * Only the push token, time zone offset and last played date are stored.
 */

/** The parts of Cloudflare's D1 database this Worker uses. */
export interface Db {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      all<T>(): Promise<{ results: T[] }>;
    };
    run(): Promise<unknown>;
    all<T>(): Promise<{ results: T[] }>;
  };
  batch(statements: unknown[]): Promise<unknown>;
}

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  DB: Db;
  PUSH_SECRET?: string;
}

export interface Device {
  token: string;
  offset: number;
  played: string | null;
  sent: string | null;
}

/** The reminder goes out at this local hour. */
export const PUSH_HOUR = 9;

/** The local date (YYYY-MM-DD) and hour for a phone `offset` minutes ahead of UTC. */
export function localTime(now: Date, offset: number): { date: string; hour: number } {
  const t = new Date(now.getTime() + offset * 60_000);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
}

/** Phones where it is 9 AM now, today's puzzle isn't done, and no reminder went out today. */
export function dueDevices(devices: Device[], now: Date): Device[] {
  return devices.filter((d) => {
    const { date, hour } = localTime(now, d.offset);
    return hour === PUSH_HOUR && d.played !== date && d.sent !== date;
  });
}

/** An APNs device token: hex, 64 characters today (allow up to 200). */
export const validToken = (t: unknown): t is string =>
  typeof t === "string" && /^[0-9a-f]{64,200}$/i.test(t);

const validOffset = (o: unknown): o is number =>
  typeof o === "number" && Number.isInteger(o) && o >= -840 && o <= 840;

const validDate = (d: unknown): d is string | null =>
  d === null || (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));

const SCHEMA =
  "CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, offset INTEGER NOT NULL, played TEXT, sent TEXT, updated TEXT NOT NULL)";

/** The app runs at capacitor://localhost, so the API allows any origin. */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS },
  });

async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b: unknown = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The push API; null for any other path (served from the static files). */
export async function handlePush(
  req: Request,
  env: Env,
  now = new Date(),
): Promise<Response | null> {
  const { pathname } = new URL(req.url);
  if (!pathname.startsWith("/api/push/")) return null;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const route = `${req.method} ${pathname}`;
  await env.DB.prepare(SCHEMA).run();

  if (route === "POST /api/push/register") {
    const b = await body(req);
    const played = b?.played ?? null;
    if (!b || !validToken(b.token) || !validOffset(b.offset) || !validDate(played))
      return json({ error: "bad request" }, 400);
    await env.DB.prepare(
      "INSERT INTO devices (token, offset, played, updated) VALUES (?1, ?2, ?3, ?4) " +
        "ON CONFLICT(token) DO UPDATE SET offset = ?2, played = COALESCE(?3, played), updated = ?4",
    )
      .bind(b.token.toLowerCase(), b.offset, played, now.toISOString())
      .run();
    return json({ ok: true });
  }
  if (route === "POST /api/push/remove") {
    const b = await body(req);
    if (!b || !validToken(b.token)) return json({ error: "bad request" }, 400);
    await env.DB.prepare("DELETE FROM devices WHERE token = ?1").bind(b.token.toLowerCase()).run();
    return json({ ok: true });
  }

  // sender only
  const secret = env.PUSH_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return json({ error: "not allowed" }, 401);

  if (route === "GET /api/push/due") {
    const { results } = await env.DB.prepare(
      "SELECT token, offset, played, sent FROM devices",
    ).all<Device>();
    return json({ tokens: dueDevices(results, now).map((d) => d.token) });
  }
  if (route === "POST /api/push/sent") {
    const b = await body(req);
    const sent = Array.isArray(b?.sent) ? b.sent.filter(validToken) : [];
    const bad = Array.isArray(b?.bad) ? b.bad.filter(validToken) : [];
    const { results } = await env.DB.prepare("SELECT token, offset FROM devices").all<Device>();
    const offsets = new Map(results.map((d) => [d.token, d.offset]));
    const statements = [
      ...sent
        .filter((t) => offsets.has(t))
        .map((t) =>
          env.DB.prepare("UPDATE devices SET sent = ?1 WHERE token = ?2").bind(
            localTime(now, offsets.get(t)!).date,
            t,
          ),
        ),
      ...bad.map((t) => env.DB.prepare("DELETE FROM devices WHERE token = ?1").bind(t)),
    ];
    if (statements.length) await env.DB.batch(statements);
    return json({ ok: true, sent: sent.length, removed: bad.length });
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return (await handlePush(req, env)) ?? env.ASSETS.fetch(req);
  },
};
