# Five-a-Side Link: plan

Started Dec 9, 2026. Last updated Dec 23, 2026 · @Shubham Banthia

This page says what the game is today, how it is built and what comes next. How data is saved is in
[data-storage.md](data-storage.md).

## Overview

Five-a-Side Link is a free, ad-free daily football puzzle: link two well-known players through a chain of club
teammates, with 2 or 3 players in between.

- **Website:** [fiveasidelink.com](https://fiveasidelink.com), live since Dec 14, 2026.
- **iPhone app:** [on the App Store](https://apps.apple.com/app/five-a-side-link/id6847486384) since Dec 19, 2026. The
  current version is 1.4.

**Who it's for.** Football fans who like Wordle-style daily games and want to share a score in a group chat.

**Limits we keep**

- No accounts, ads, paywalls or trackers. We only count visits (without cookies) and anonymous daily totals.
- The game runs on the device and works offline. The only server code is one small endpoint for the daily totals.
- No club crests, logos or player photos. Player and club names are plain text.
- No data from sites that forbid scraping.
- One shared engine powers the website and the phone apps.

## Game rules

One puzzle a day, the same for everyone: link the start player to the end player with 2 or 3 players in between.

**What counts as a link**

- Two players link if they both appeared for the same club in the same season: top 5 European leagues, 2010-11 on.
- League, cup and European games count. Super cups and the Club World Cup count in the season they were played.
- National teams and friendlies don't count.
- Every link is a sure yes or no.

**Playing**

- The app opens on a front page with today's match-up and a countdown. A tap opens the pitch.
- Fill the spots in any order. The third player is optional. Tap a player to change or remove them.
- A player can be used once, and the start and end players can't be used in between.
- Nothing is checked until you submit. Then every link is checked in order.

**Search**

- Every player in the data (about 12,000) can be found, not only right answers, so search gives nothing away.
- Results start after 2 letters and show the top 6, by match quality and then fame. Accents, capitals, missing spaces
  and small typos are fine.
- Each result shows only position and nationality.

**Cards, hint and score**

- **Yellow card:** the first wrong submit. The right links are named and kept, the other players are cleared, and you
  get one more try. This is the one lifeline.
- **Red card:** a second wrong submit. The game is lost and one valid answer is shown, with clubs and seasons.
- **Hint (one per game):** describes one player by position, club and seasons, with no name. For example: "An attacker
  who played with John Stones at Manchester City, 2022-23 to 2025-26." It builds on the picks already made: it keeps as
  many as it can and says which to move or take out. A pick that doesn't link to the one before it goes if the chain is
  shorter without it. If the picks already link the two players, the hint isn't used up.
  It can be read again for free. Any other proven link works too.
- **Score:** 3 stars for a clean win, minus 1 for the hint and minus 1 for the lifeline. A loss or give up scores 0.
- **Shortest link:** winning with the fewest players possible earns a 🎯 badge.
- **Give up:** ends the game as a loss and shows an answer.

**Daily reset and stats**

- A new puzzle opens at the player's own midnight.
- Stats show games played, win rate, current and best streak, and how many games ended with 3, 2 or 1 stars or a loss.
- A loss or a missed day ends the streak.

## Daily puzzles

`pnpm --filter @cylt/pipeline puzzles` adds days to `apps/web/public/data/puzzles.json`. It is filled up to
Dec 8, 2027.

- Start and end players come from the 400 most viewed players on English Wikipedia with a page in 40 or more languages.
- Each one started their senior career in 2010-11 or later and played for a Premier League club or one of 10 other
  big European clubs. At least one of the two played in the Premier League.
- The shortest link between them needs 2 or 3 players.
- No start or end player comes back within 30 days, and no pair is repeated.
- Every 7th puzzle includes a player whose first season in our data is 2020-21 or later.
- `puzzles:review` prints the next 30 with an answer and lists any that new data broke. `puzzles --fix-broken` swaps
  only those days.
- On 6 big game days (Jan 10 to May 9, 2027), a hand-picked pair links a current player from each club. A `special` entry
  in `puzzles.json` turns on the pop-up, the badge and the club colors. These pairs can break the popularity and 2010-11
  debut rules, not the link rule.
- Each club has one color and one text color, the same in every big game. If the two clubs look alike, the away club's
  two colors swap, like an away kit.
- For 30 days before and after a big game, other puzzles leave out both clubs' current players. Making room for that
  brought some players back sooner than 30 days, but never sooner than 21.
- Check each big game pair again a week before its match: the date can move, and so can the players.

The first few days were made with earlier rules. The exact lists are in `pipeline/src/puzzles/puzzles.ts`.

## Teammate data

- The weekly "Data teammates" workflow gets every top 5 league club season, keeps players with at least 1 appearance,
  and publishes a new data file for the game if anything changed.
- It also writes reports to `pipeline/review`: what changed, names it cleaned, and well-known players it could not
  find. Its last step checks that upcoming puzzles still work.
- A Claude scheduled task starts it every Sunday night and reports success or failure.
- On Dec 21, 2026 it held 12,078 players, 1,671 club seasons and 471,688 linked pairs. The latest numbers are in
  [season-rule-report.md](../pipeline/review/season-rule-report.md).

## Sharing

The share text gives nothing away:

```
Five-a-Side Link · Dec 16
⭐⭐ 🎯 · 💡
https://fiveasidelink.com/
```

- ⭐ stars, 🎯 shortest link, 💡 hint used, 🟨 yellow card. A loss is 🟨🟥 and giving up is 🏳️.
- "Share result" opens the phone's share sheet, or copies the text if there isn't one. Copy, WhatsApp, X and Reddit
  buttons sit below it.
- Links show one fixed preview image. On an iPhone with the app installed, they open the app.

## How it is built

- **Monorepo:** pnpm workspaces, TypeScript, Vitest, ESLint and Prettier. CI runs them all on every pull request.
- **Engine** (`packages/engine`): rules, link checks, shortest path, hint, score, search and puzzle maker. No UI code
  and no network. The pipeline and the game use the same code.
- **Website** (`apps/web`): Vite and React with its own styles, and fonts served from our site. The data loads in a
  background worker so the page stays quick. A service worker makes it work offline.
- **Hosting:** a Cloudflare Worker (`wrangler.jsonc`) serves the files and `/api/count`.
- **iPhone app** (`apps/web/ios`): Capacitor around the same website, plus sharing, haptics, saved progress, iCloud
  sync, a 9:00 AM reminder and a Home Screen widget.
- **Android app** (`apps/web/android`): the same Capacitor wrap, with sharing, haptics, saved progress, the phone's own
  Google backup and the reminder, which may come a few minutes after 9:00. The phone's back button closes one thing at a
  time (`src/back.ts`). No Home Screen widget yet.
- **Workflows** (`.github/workflows`):
  - `ci.yml`: checks on every pull request.
  - `data-teammates.yml`: the weekly data job.
  - `data-pull.yml`: refreshes the player list.
  - `ios.yml`: iPhone test build, started by hand.
  - `android.yml`: Android test build with emulator screenshots.
  - `release.yml`: App Store release, started by hand.
  - `wikipedia-coverage.yml`: a report only; it changes no game data.

## Status

| Milestone               | Status                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| M0 · Setup              | Done                                                                                                             |
| M1 · Data spike         | Done                                                                                                             |
| M2 · Data pipeline      | Done                                                                                                             |
| M3 · Game engine        | Done                                                                                                             |
| M4 · Puzzle generator   | Done                                                                                                             |
| M5 · Core game screen   | Done                                                                                                             |
| M6 · Share and stats    | Done                                                                                                             |
| M7 · Polish and offline | Done                                                                                                             |
| M8 · Web launch         | Live. Left: post in football communities (#63) and check daily players each week against the target of 100 (#64) |
| M9 · Extra features     | Not started: endless mode (#65, #66), only if players ask                                                        |
| M10 · iPhone app        | Done, live on the App Store                                                                                      |
| M11 · Android app       | Test build made. Left: a Google Play account, app signing, the store page and Google's testing rules             |

**App Store versions**

The list of what each version brought is in `apps/web/src/releases.ts`. Players see it on the "Release log" page, linked
from About. Before each release, add an entry there. Its date is the day it is sent to Apple (steps in the
[README](../README.md#how-it-ships)). Give it a `popup` only for big news: players who already know the
game see that once, on the front page.

**Next, in this order**

1. Smart hint that follows the player's picks, for version 1.5 (#151, PR 161).
2. Older seasons, from 2005-06 (PR 154), then from 2000-01.

**Later ideas:** a page with the last 7 days, an email report from the
weekly data job (#138), national team teammates (#91), Game Center and Siri.

## Working rules

- Start each task on a new branch from `main`.
- Never commit, push, open a pull request or merge without showing the exact change and getting a yes.
- Every engine function ships with unit tests. Work is done only when CI is green.
- Ask before changing the engine's public API.
- Don't add accounts, ads, trackers, crests, logos or player photos.
- Update these docs in the same pull request when the rules or the way we keep data change.
- Keep the repo and README about the game only.
