import { describe, expect, it } from "vitest";
import { dueDevices, handlePush, localTime, validToken, type Db, type Env } from "./worker";

const T = "a".repeat(64);
const U = "b".repeat(64);

/** A tiny in-memory stand-in for D1, enough for the SQL the Worker runs. */
function fakeDb() {
  const rows = new Map<
    string,
    { token: string; offset: number; played: string | null; sent: string | null }
  >();
  const exec = (sql: string, v: unknown[]) => {
    if (sql.startsWith("INSERT")) {
      const [token, offset, played] = v as [string, number, string | null];
      const old = rows.get(token);
      rows.set(token, {
        token,
        offset,
        played: played ?? old?.played ?? null,
        sent: old?.sent ?? null,
      });
    } else if (sql.startsWith("DELETE")) rows.delete(v[0] as string);
    else if (sql.startsWith("UPDATE")) {
      const r = rows.get(v[1] as string);
      if (r) r.sent = v[0] as string;
    }
    return { results: [...rows.values()] };
  };
  const stmt = (sql: string, v: unknown[] = []) => ({
    bind: (...b: unknown[]) => stmt(sql, b),
    run: async () => exec(sql, v),
    all: async <X>() => exec(sql, v) as unknown as { results: X[] },
  });
  const db: Db = {
    prepare: (sql) => stmt(sql),
    batch: async (s) => Promise.all((s as { run(): Promise<unknown> }[]).map((x) => x.run())),
  };
  return { db, rows };
}

const env = (db: Db): Env => ({
  DB: db,
  PUSH_SECRET: "s3cret",
  ASSETS: { fetch: async () => new Response("site") },
});
const post = (path: string, b: unknown, auth?: string) =>
  new Request(`https://fiveasidelink.com${path}`, {
    method: "POST",
    body: JSON.stringify(b),
    headers: auth ? { authorization: `Bearer ${auth}` } : {},
  });
const get = (path: string, auth?: string) =>
  new Request(`https://fiveasidelink.com${path}`, {
    headers: auth ? { authorization: `Bearer ${auth}` } : {},
  });

describe("push times", () => {
  it("gives the phone's local date and hour", () => {
    const now = new Date("2026-12-16T17:00:00Z");
    expect(localTime(now, -480)).toEqual({ date: "2026-12-16", hour: 9 }); // California
    expect(localTime(now, 330)).toEqual({ date: "2026-12-16", hour: 22 }); // India
    expect(localTime(new Date("2026-12-16T02:00:00Z"), -480).date).toBe("2026-12-15");
  });
  it("reminds only at 9 AM local, if not played or already reminded today", () => {
    const now = new Date("2026-12-16T17:00:00Z");
    const d = (offset: number, played: string | null = null, sent: string | null = null) => ({
      token: T,
      offset,
      played,
      sent,
    });
    expect(dueDevices([d(-480)], now)).toHaveLength(1);
    expect(dueDevices([d(-480, "2026-12-16")], now)).toHaveLength(0);
    expect(dueDevices([d(-480, "2026-12-15")], now)).toHaveLength(1);
    expect(dueDevices([d(-480, null, "2026-12-16")], now)).toHaveLength(0);
    expect(dueDevices([d(0)], now)).toHaveLength(0);
  });
  it("checks tokens", () => {
    expect(validToken(T)).toBe(true);
    expect(validToken("xyz")).toBe(false);
    expect(validToken(42)).toBe(false);
  });
});

describe("push API", () => {
  const now = new Date("2026-12-16T17:00:00Z");
  it("serves the site for other paths", async () => {
    const { db } = fakeDb();
    expect(await handlePush(get("/"), env(db), now)).toBeNull();
  });
  it("registers, keeps the last played date, and removes", async () => {
    const { db, rows } = fakeDb();
    const e = env(db);
    expect(
      (await handlePush(
        post("/api/push/register", { token: T, offset: -480, played: "2026-12-15" }),
        e,
        now,
      ))!.status,
    ).toBe(200);
    await handlePush(post("/api/push/register", { token: T, offset: -480, played: null }), e, now);
    expect(rows.get(T)).toMatchObject({ offset: -480, played: "2026-12-15" });
    await handlePush(post("/api/push/remove", { token: T }), e, now);
    expect(rows.size).toBe(0);
  });
  it("answers the app's CORS check", async () => {
    const { db } = fakeDb();
    const r = await handlePush(
      new Request("https://fiveasidelink.com/api/push/register", { method: "OPTIONS" }),
      env(db),
      now,
    );
    expect(r!.status).toBe(204);
    expect(r!.headers.get("access-control-allow-origin")).toBe("*");
  });
  it("rejects bad input", async () => {
    const { db } = fakeDb();
    const r = await handlePush(
      post("/api/push/register", { token: "no", offset: 0 }),
      env(db),
      now,
    );
    expect(r!.status).toBe(400);
    const r2 = await handlePush(
      post("/api/push/register", { token: T, offset: 5000 }),
      env(db),
      now,
    );
    expect(r2!.status).toBe(400);
  });
  it("lets only the sender list and mark phones", async () => {
    const { db, rows } = fakeDb();
    const e = env(db);
    await handlePush(post("/api/push/register", { token: T, offset: -480, played: null }), e, now);
    await handlePush(post("/api/push/register", { token: U, offset: -480, played: null }), e, now);
    expect((await handlePush(get("/api/push/due"), e, now))!.status).toBe(401);
    expect((await handlePush(get("/api/push/due", "wrong"), e, now))!.status).toBe(401);
    const due = await (await handlePush(get("/api/push/due", "s3cret"), e, now))!.json();
    expect(due).toEqual({ tokens: [T, U] });
    await handlePush(post("/api/push/sent", { sent: [T], bad: [U] }, "s3cret"), e, now);
    expect(rows.get(T)!.sent).toBe("2026-12-16");
    expect(rows.has(U)).toBe(false);
    const again = await (await handlePush(get("/api/push/due", "s3cret"), e, now))!.json();
    expect(again).toEqual({ tokens: [] });
  });
});
