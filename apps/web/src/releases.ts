/**
 * What each version brought, newest first. The "Release log" page shows all of it.
 * Add an entry before each App Store release, in words a player would use.
 */
export interface Release {
  version: string;
  /** The day it was sent to Apple for review (Pacific time), "YYYY-MM-DD". Left out until then. */
  date?: string;
  notes: string[];
  /** Only for big news: said once in a pop-up. Small fixes leave this out. */
  popup?: { title: string; text: string };
}

export const RELEASES: Release[] = [
  {
    version: "1.6",
    notes: [
      "Big game days: when two big clubs meet, the puzzle links a current player from each.",
      "Tap Check my link and each pair's careers run side by side until the seasons they shared line up.",
      "A goal when you link them, and a referee who shows you the card when you don't.",
    ],
    popup: {
      title: "New animations",
      text: "Checking your link just got more fun. Play today's puzzle to see it.",
    },
  },
  {
    version: "1.5",
    date: "2026-12-27",
    notes: [
      "The hint now follows the players you've already picked.",
      "Fixed the country or name of 147 players.",
      "A release log, so you can see what changed.",
    ],
    popup: {
      title: "A smarter hint",
      text: "The hint now follows the players you've already picked, and tells you if one doesn't fit.",
    },
  },
  {
    version: "1.4.1",
    date: "2026-12-23",
    notes: [
      "The game asks before it uses your hint.",
      "Clubs and seasons sit on the lines between players.",
      "Won with 3 players? You can see a 2-player link.",
      "Removed wrong club seasons from the player data.",
    ],
  },
  {
    version: "1.4",
    date: "2026-12-23",
    notes: [
      "A new front page with today's challenge.",
      "Build your link on a pitch: tap a spot, pick a player.",
      "The hint now describes one player you could use.",
      "A simpler start, with less to read before you play.",
    ],
  },
  { version: "1.3", date: "2026-12-21", notes: ["A new app icon and logo."] },
  {
    version: "1.2",
    date: "2026-12-21",
    notes: [
      "A new look with a live scoreboard.",
      "Shared fiveasidelink.com links open in the app.",
      "Super cup and Club World Cup games now count.",
    ],
  },
  {
    version: "1.1",
    date: "2026-12-20",
    notes: [
      "A wrong answer now shows a yellow card and keeps your correct players. A second one is a red card and shows a right link.",
      "Hint and Give up are easier to find.",
      "Your streak shows at the top.",
      "Daily puzzles use better-known players.",
    ],
  },
  {
    version: "1.0",
    date: "2026-12-19",
    notes: [
      "The first iPhone version: a new pair to link every day.",
      "Stats and streak, synced with iCloud.",
      "A Home Screen streak widget.",
      "An optional daily reminder at 9 AM.",
    ],
  },
];

/** The newest version with a pop-up, unless this player has already seen it. */
export function unseenNews(seen: string | null, releases = RELEASES): Release | null {
  const latest = releases.find((r) => r.popup);
  return latest && latest.version !== seen ? latest : null;
}

export const releaseDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
