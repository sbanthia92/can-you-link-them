import { describe, expect, it, vi } from "vitest";
import { countPlay, playReport } from "./count";
import { handleApi, parsePlay, type Db } from "./worker";
import type { Game } from "@cylt/engine";

const game = (over: Partial<Game> = {}) =>
  ({
    puzzle: { date: "2026-12-16", number: 3, start: "A", end: "B" },
    slots: [null, null, null],
    submissions: [{ chain: ["A", "X", "Y", "B"], ok: true }],
    status: "won",
    hint: null,
    lifelineUsed: false,
    fewest: 2,
    ...over,
  }) as unknown as Game;

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("play report", () => {
  it("sums up a finished game, nothing about the player", () => {
    expect(playReport(game(), false)).toEqual({
      date: "2026-12-16",
      won: true,
      stars: 3,
      hint: false,
      lifeline: false,
      shortest: true,
      app: false,
    });
    expect(playReport(game({ status: "playing" } as Partial<Game>), false)).toBeNull();
  });
  it("is sent once per puzzle, and again later if it failed", async () => {
    const s = store();
    const fail = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await countPlay(s, game(), false, fail as unknown as typeof fetch)).toBe(false);
    const ok = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await countPlay(s, game(), true, ok as unknown as typeof fetch)).toBe(true);
    expect(ok).toHaveBeenCalledWith("https://fiveasidelink.com/api/count", expect.anything());
    expect(await countPlay(s, game(), true, ok as unknown as typeof fetch)).toBe(false);
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

describe("count endpoint", () => {
  const run = vi.fn();
  const db: Db = {
    prepare: (sql) => ({
      bind: (...v) => ({ run: async () => run(sql, v) }),
      run: async () => run(sql, []),
    }),
  };
  const env = { DB: db, ASSETS: { fetch: async () => new Response("site") } };
  const post = (b: unknown) =>
    new Request("https://fiveasidelink.com/api/count", { method: "POST", body: JSON.stringify(b) });

  it("checks reports", () => {
    const ok = {
      date: "2026-12-16",
      won: true,
      stars: 2,
      hint: true,
      lifeline: false,
      shortest: false,
      app: true,
    };
    expect(parsePlay(ok)).toEqual(ok);
    expect(parsePlay({ ...ok, stars: 5 })).toBeNull();
    expect(parsePlay({ ...ok, won: false })).toBeNull(); // a loss has 0 stars
    expect(parsePlay({ ...ok, date: "today" })).toBeNull();
    expect(parsePlay(null)).toBeNull();
  });
  it("adds to the day's totals and serves the site for other paths", async () => {
    const r = await handleApi(
      post({
        date: "2026-12-16",
        won: true,
        stars: 3,
        hint: false,
        lifeline: false,
        shortest: true,
        app: false,
      }),
      env,
    );
    expect(r!.status).toBe(204);
    const [sql, values] = run.mock.calls.at(-1)!;
    expect(sql).toMatch(/ON CONFLICT\(date, platform\)/);
    expect(values).toEqual(["2026-12-16", "web", 1, 1, 0, 0, 0, 0, 1]);
    expect((await handleApi(post({ nope: 1 }), env))!.status).toBe(400);
    expect(await handleApi(new Request("https://fiveasidelink.com/"), env)).toBeNull();
  });
});
