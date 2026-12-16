/**
 * Reports each finished daily puzzle once to our private tally (see worker.ts).
 * Only totals are kept; nothing identifies the player. Admin replays,
 * previews and the warm-up are never counted.
 */
import { score, type Game } from "@cylt/engine";
import type { Play } from "./worker";

const SITE = "https://fiveasidelink.com/";

export function playReport(game: Game, app: boolean): Play | null {
  if (game.status === "playing") return null;
  const s = score(game);
  return {
    date: game.puzzle.date,
    won: s.result === "won",
    stars: s.stars,
    hint: s.hintUsed,
    lifeline: s.lifelineUsed,
    shortest: s.shortest,
    app,
  };
}

/** Sends the report once per puzzle (remembered on the device). */
export async function countPlay(
  store: Pick<Storage, "getItem" | "setItem">,
  game: Game,
  app: boolean,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const report = playReport(game, app);
  if (!report) return false;
  const key = `fsl:counted:${report.date}`;
  if (store.getItem(key)) return false;
  try {
    const r = await send(`${app ? SITE : "/"}api/count`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true,
    });
    if (!r.ok) return false;
    store.setItem(key, "1");
    return true;
  } catch {
    return false; // offline: try again next time the game is opened
  }
}
