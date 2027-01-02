# How we keep data

Last checked against the code: Dec 23, 2026.

**In short:** the game's data is plain files served by the website. A player's progress stays on their own
device (and in their own iCloud in the iPhone app). Our only database holds anonymous daily totals.

| What                                 | Where it lives                                 | Who can see it            |
| ------------------------------------ | ---------------------------------------------- | ------------------------- |
| Teammate data and puzzles            | JSON files in this repo, served by the website | Everyone                  |
| A player's games, stats and settings | Their browser, or the iPhone app's own storage | Only the player           |
| Copy of the app's saved data         | The player's own iCloud                        | Only the player and Apple |
| Streak and week for the widget       | Shared storage on the iPhone                   | Only the player           |
| Totals of how each day's puzzle went | Cloudflare D1 database `fiveasidelink-stats`   | Only us                   |

## Privacy

- There are no accounts, so nothing we store says who a player is.
- When someone finishes a daily puzzle, we add one to that day's totals: whether it was solved, the stars, whether the
  hint or lifeline was used, whether it was the shortest link, and whether it was played on the website or in the app.
  Only the totals are kept, with nothing that identifies the player or their device.
- The [privacy page](../apps/web/public/privacy.html) tells players the same. If this page changes, check that one too.

## 1. Game data (teammates and puzzles)

Files in `apps/web/public/data`:

- `pack-<version>.json`: every player, plus who appeared for each club in each season. About 290 KB when compressed.
  Links are not stored: the game works them out from the squads each time it loads.
- `latest.json`: the version and file name of the newest pack.
- `puzzles.json`: one row per day with the number, date, start player and end player. It now runs to Dec 8, 2027.
- `numbers.json`: shirt numbers by player, club and season, from English Wikipedia season pages (CC BY-SA). Only for the shirts on the pitch; links never use it. Refresh with `pnpm --filter @cylt/pipeline numbers --refresh`.
  The day of a big game also has a `special`: the competition, and the two clubs with their colors.
  Answers are not stored: the engine finds them.

**How it changes**

- The weekly "Data teammates" workflow writes a new pack only when the data changed, and raises the version.
  The newest 2 packs are kept, so a player who is mid-download still finds their file.
- The full link list (`pipeline/raw/season-links.json.gz`) and the reports in `pipeline/review` are committed too.
- Players who appeared but aren't in API-Football's lists are added from `pipeline/raw/missing-players.json`. Each club season there was checked on Wikipedia (1+ appearance for the first team).
- Players whose name or birth date is wrong in the Wikidata list (Joaquín was "elpisha") are corrected in `pipeline/raw/right-players.json`, so their API-Football record can be matched.
- Raw API answers are never committed. They sit only in the GitHub Actions cache.
- Played puzzles stay as they are. New days are added at the end, and an upcoming day is swapped only if new data
  breaks it.

**How it reaches the player**

- **Website:** it asks for the newest files each time it opens. A service worker (`apps/web/sw/sw.js`) keeps a copy of
  the page, the newest pack and all the puzzles, so the game opens offline after one visit. Each new site build
  replaces the old copy.
- **iPhone app:** the app ships with a copy of the data. Each time it opens, it first asks fiveasidelink.com for the
  newest files. If that takes over 5 seconds or fails, it uses the copy it shipped with. The newer files are used for
  that session only and are not saved.

## 2. A player's progress

Saved as small text entries, by key:

| Key                         | What it holds                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `cylt:game:<puzzle number>` | The whole game for that day: picks, tries, hint, lifeline, result. A refresh picks up where you left off.  |
| `fsl:results`               | One number per finished puzzle: 1 to 3 stars, or 0 for a loss. Stats and streaks are worked out from this. |
| `fsl:help-seen`             | The player has opened a game, so the first-visit line is hidden.                                           |
| `fsl:news-seen`             | The last version whose "What's new" pop-up was seen, so it shows only once.                                |
| `fsl:reminder`              | The daily reminder is on or off (iPhone app only).                                                         |
| `fsl:counted:<date>`        | That day was already added to our totals, so it is never counted twice.                                    |
| `fsl:admin`                 | Admin mode is on in this browser (testing only, never synced).                                             |

- **Website:** kept in the browser's `localStorage`. Clearing the site's data, or using another browser, starts fresh.
- **iPhone app:** kept in the app's native storage (Capacitor Preferences), which iOS does not clear the way it can
  clear browser storage. It is read once at start, then every change is written straight away.
- The website and the app do not share progress.
- If storage is full or blocked on the website, the game can still be played, but it won't resume.

Code: `apps/web/src/storage.ts`, `stats.ts` and `native.ts`.

## 3. iCloud sync (iPhone app)

- The app copies everything in the table above, except admin mode, to the player's own iCloud key-value storage.
  Progress comes back on a new iPhone or after a reinstall.
- iCloud keeps only the newest 7 games, because Apple allows at most 1,024 keys. All results sit in one key, so stats
  and streaks are complete.
- Known gap: `fsl:counted:<date>` adds one key a day and is never cleaned up, so a daily player would reach that limit
  after almost 3 years.
- The two copies are joined each time the app opens:
  - Results from both are combined. If both have the same day, this phone wins.
  - A finished game beats one still being played.
  - For anything else, this phone wins.
- If iCloud is off, the app works the same with the phone's copy only.

Code: `mergeSaved` and `openStore` in `apps/web/src/native.ts`, and `FslNativePlugin.swift`.

## 4. Home Screen widget

The app hands the widget one small entry (`widget`) through storage that only the two of them share (App Group
`group.com.fiveasidelink.app`). It holds the current and best streak, today's result and the last 7 days. It is
rewritten when the app opens and after each game. The widget moves to the next day by itself at midnight.

Code: `apps/web/src/widget.ts` and `StreakWidget.swift`.

## 5. Daily reminder

The reminder is set on the phone itself, for 9:00 AM on each of the next 14 days. The list is rebuilt each time the app
opens, and today is left out once the puzzle is done. There is no server and no list of devices.

## 6. Our daily totals

When a daily puzzle ends, the game sends one short report to `/api/count` on our Cloudflare Worker. The Worker adds it
to that day's row and does not keep the report.

- **Database:** Cloudflare D1, `fiveasidelink-stats`, one table called `daily`.
- **One row per date and platform** (`web` or `app`), with totals for: played, won, 3, 2 and 1 stars, hint used,
  lifeline used, and shortest link.
- **Not stored:** names, IP addresses, device ids, or the players someone picked.
- Games played in admin mode, or for a day that isn't today, are never counted.
- If the player is offline, the report is tried again the next time that day's game is opened.
- Nothing deletes old rows: the totals are kept for good.

To read it, open the Cloudflare dashboard, then D1, `fiveasidelink-stats`, Console:

```sql
SELECT * FROM daily ORDER BY date DESC;
```

Code: `apps/web/src/count.ts` and `worker.ts`.

## 7. Outside this repo

- **Visits:** Cloudflare Web Analytics counts page views on the website, without cookies. It is not in the iPhone app.
- **Problem reports:** "Report a problem" opens the player's own email app. We only get what they choose to send.
- **Keys:** API and App Store keys are GitHub repo secrets. None are stored in the code.
