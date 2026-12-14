import { describe, expect, it } from "vitest";
import type { PackManifest } from "@cylt/engine";
import { fetchNewerPack, type FetchLike } from "./pack-update";

const manifest: PackManifest = {
  version: 5,
  file: "pack-5.json",
  built: "2026-12-14",
  players: 1,
  squads: 0,
};
const pack = {
  meta: { built: "2026-12-14", rule: "r", source: "s", version: 5 },
  players: [["A", "Al", 1]],
  clubs: [],
  squads: [],
};

/** A fake server holding these files; records the URLs asked for. */
function server(files: Record<string, unknown>, asked: string[] = []): FetchLike {
  return async (url) => {
    asked.push(url);
    const body = files[url];
    return { ok: body !== undefined, json: async () => body };
  };
}
const files = { "/data/latest.json": manifest, "/data/pack-5.json": pack };

describe("fetchNewerPack", () => {
  it("downloads a newer pack", async () => {
    const r = await fetchNewerPack("/data/", 4, server(files));
    expect(r?.manifest.version).toBe(5);
    expect(r?.pack.players).toHaveLength(1);
  });
  it("downloads when the game has no pack yet", async () => {
    expect(await fetchNewerPack("/data/", null, server(files))).not.toBeNull();
  });
  it("only checks latest.json when up to date", async () => {
    const asked: string[] = [];
    expect(await fetchNewerPack("/data/", 5, server(files, asked))).toBeNull();
    expect(asked).toEqual(["/data/latest.json"]);
  });
  it("ignores a missing or mismatched pack file", async () => {
    expect(await fetchNewerPack("/data/", 4, server({ "/data/latest.json": manifest }))).toBeNull();
    const wrong = {
      ...files,
      "/data/pack-5.json": { ...pack, meta: { ...pack.meta, version: 4 } },
    };
    expect(await fetchNewerPack("/data/", 4, server(wrong))).toBeNull();
  });
  it("returns null when offline", async () => {
    const offline: FetchLike = async () => {
      throw new Error("offline");
    };
    expect(await fetchNewerPack("/data/", 4, offline)).toBeNull();
  });
});
