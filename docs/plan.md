# Five-a-Side Link — Build Plan

Dec 9, 2026 · @Shubham Banthia

## Overview

Five-a-Side Link is a free, ad-free daily football puzzle: connect two famous players through a chain of club teammates, with exactly 3 players in between. It ships as a web app first and an iOS app second.

**How it plays.** Everyone gets the same two players each day, for example Erling Haaland and Luis Suárez. You fill in the 3 players between them, then submit. Each player must have played for the same club in the same season as the one before. The chain is checked link by link on submit. You get 1 lifeline (a second try) and 1 hint.

**Who it's for.** Football fans who like Wordle-style daily games and want to share a score in a group chat.

**Hard constraints**

- No backend. All data and puzzles ship with the app and work offline.
- No ads, no accounts, no paywalls, no tracking beyond cookieless page-view analytics.
- No club crests, logos or player photos. Player names and club names as plain text only.
- Data comes from API-Football season player lists and Wikidata (CC0). No Transfermarkt or other scraped data.
- One shared engine powers both the web app and the iOS app. All UI follows the style guide at github.com/sbanthia92/Style-guide: read its CLAUDE.md, link ui.css, use only its tokens, and pass its check script.
- v1 ships in about 2 weeks: daily puzzle, search, link checks, hints, share card, stats.

## Decisions (Dec 12, 2026)

These replace anything below that disagrees with them.

1. **Teammate rule (final, Dec 13):** teammates = appeared for the same club in the same season. Top 5 leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1), 2010-11 onward; national teams never count. Built from API-Football season player lists (1+ appearance), refreshed weekly by the "Data teammates" job. Every pair is a sure yes or no.
2. **Every link must be sure.** The game never answers "can't confirm". Unsure pairs are settled before launch or left out.
3. **One-time clean list:** API-Football line-ups settle pairs from about 2005 on (to be confirmed by the coverage check). Older pairs: an AI agent finds a match source offline, and the owner approves.
4. **Answer checking (decided Dec 14):** exactly 3 players between start and end, checked once on submit, link by link. 1 lifeline (one more try after a wrong submit) and 1 hint. Score: 3 stars, minus 1 for the hint and 1 for the lifeline.
5. **Weekly refresh:** a GitHub Actions job pulls new API-Football line-ups; AI only for player reports and odd cases.
6. **On-device data:** the game ships who appeared for each club in each season (about 250 KB gzipped) and builds the links on load. The weekly job publishes a versioned data file; the web game and the app download a newer one in the background. No app store update needed.
7. **No live AI judge.** AI is used only offline, at build time.
8. **Daily puzzle:** one puzzle a day, the same for everyone (this is what makes sharing work).
9. **Demo:** a fixed set of 5 puzzles, the same for everyone, playable once. Results are saved on the device only (clearing browser data resets it, which is fine for a demo). Unlimited practice mode waits for v1.1, and only if players ask.

## Game rules

One puzzle a day: link the start player to the end player with exactly 3 players in between (5 players, 4 links).

**What counts as a link**

- Two players link if they appeared for the same club in the same season (top 5 leagues, 2010-11 on).
- Club links only. National teams don't count, and the game says so.
- Every link is a sure yes or no. There are no "likely" links.

**Playing a puzzle**

- The start and end players are fixed. You fill the 3 slots in any order and can change or clear any slot before submitting.
- A player can appear only once, and the start and end players can't be used in a slot.
- Nothing is checked until you submit. Then all 4 links are checked in order, each showing its club and season, or a broken link.

**Search**

- Every player in the pack (about 12,000) is searchable, not just valid answers, so search never gives the answer away.
- Results start after 2 letters and show the top 6, ranked by match quality, then fame. Accents and case are ignored.

**Lifeline, hint and scoring**

- Lifeline: after a wrong submit you see which links broke and get one more try. A second wrong submit loses.
- Hint (one per game): describes one player by position, club and seasons, with no name. It builds on the player's own picks: it keeps as many as it can, and says which to move or take out. If the picks already link the two players, the hint isn't used up.
- Score: 3 stars for a first-try win, minus 1 for using the hint, minus 1 for using the lifeline. A loss scores 0.
- Give up: ends the game as a loss.
- After a loss the game shows one valid answer, with each club and season.

**Daily reset and stats**

- A new puzzle unlocks at local midnight. The puzzle number counts days since launch.
- A countdown shows the time to the next puzzle.
- Stats kept on the device: games played, win rate, current and best streak, and how many games ended with 3, 2, 1 stars or lost.

## Player pool and puzzle generation

**Source data**

- Player list from Wikidata (names, birth dates, fame). Fame = number of Wikipedia language editions.
- Club seasons from API-Football season player lists: top 5 leagues, 2010-11 on, 1+ appearance.
- The weekly "Data teammates" job rebuilds the pack and publishes `pack-<version>.json` and `latest.json`; it also checks that upcoming puzzles still work.

**Making daily puzzles** (`pnpm --filter @cylt/pipeline puzzles`)

- Start and end players come from the 500 most famous players.
- Every puzzle has a valid answer with 3 different players in between, and the two players were never teammates themselves.
- No start or end player is reused within 30 days, and no pair is ever repeated.
- The first of every 7 puzzles pairs an early player (last season 2015-16 or before) with a recent one (first season 2020-21 or later).
- Puzzles go into `apps/web/public/data/puzzles.json`, 365 days at a time. `puzzles:review` prints the next 30 with an answer for a check by hand.

## Sharing

One Share button opens the phone's own share sheet, so WhatsApp, iMessage, X, Reddit, Instagram and the rest all work. Direct buttons are the fallback.

**Share text (spoiler-free, no player names)**

```
Five-a-Side Link #42 ⭐⭐
🟩🟩🟥🟩
🟩🟩🟩🟩
💡
[link to today's puzzle]
```

- One row per try, one square per link: green = good link, red = broken.
- Stars after the number; ❌ for a loss, 🏳️ for a give up. 💡 = hint used.
- The link opens today's puzzle directly.

**How sharing works**

- Mobile: Web Share API (`navigator.share`) opens the native share sheet.
- Desktop or no Web Share: Copy button, plus WhatsApp (`wa.me`), X (tweet intent) and Reddit (submit link) buttons.
- iOS app: Capacitor Share plugin, same text.
- Link previews: one static Open Graph image with the logo and tagline, so a pasted link looks good in every chat app. No per-day image, since there is no server.
- Universal links (later, with the iOS app): a shared link opens the app if it's installed, otherwise the website.

## Architecture

Three parts in one TypeScript monorepo: **Engine** (data and game logic), **UI** (the website) and **App** (the iOS wrapper). The engine is written once and used by both.

&#91;embedded content: architecture · engine, UI, app\]

The pipeline and the game share the same BFS code, so par in the puzzle file always matches what the game checks.

**Tech stack**

- Monorepo: pnpm workspaces, TypeScript everywhere, Vitest for tests.
- Engine: plain TypeScript, no UI code, runs in Node (pipeline) and the browser (game).
- Data: Wikidata SPARQL, output as gzipped JSON loaded into memory. No SQLite.
- UI: Vite + React styled only with the style guide's ui.css (no CSS framework), a small fuzzy-search library for autocomplete, a service worker for offline.
- Hosting: Cloudflare Pages with Cloudflare Web Analytics.
- App: Capacitor for iOS, with the Share, Preferences, Haptics and Local Notifications plugins.
- Needs before M10: an Apple Developer account ($99 a year) and a Mac with Xcode.

## Milestones and tasks

12 milestones from an empty repo to the App Store and Google Play. M1 is a go/no-go gate: if the data fails, stop before any UI work.

### M0 · Setup (all)

- [ ] Create a pnpm monorepo with `packages/engine`, `pipeline` and `apps/web`.
- [ ] Add TypeScript, ESLint, Prettier and Vitest across the repo.
- [ ] Add GitHub Actions CI that runs lint, type check and tests on every PR.
- [ ] Write a README with what the game is and how to run it.

### M1 · Data spike, go/no-go (Engine)

- [ ] Write a Wikidata SPARQL query for male footballers' club stints with dates, 1990 onward.
- [ ] Save the raw results as JSON under `pipeline/raw`.
- [ ] Spot-check 20 famous players' stints against their Wikipedia pages.
- [ ] Report what share of stints have day, month or only year precision.
- [ ] Find the shortest path from Haaland to Henry on the raw data.
- [ ] Report the par spread across 200 random pairs of famous players.
- [ ] Write the findings and a go/no-go call in `docs/spike.md`.

### M2 · Data pipeline (Engine)

- [ ] Filter out youth, reserve, B and age-group teams.
- [ ] Keep loans as normal stints.
- [ ] Merge renamed and duplicate clubs into one club ID.
- [ ] Compute each player's fame score from their Wikipedia language count.
- [ ] Select the \~5,000-player pool by fame score and top-flight play.
- [ ] Build search fields: full name, known-as name, accent-free and lowercase forms.
- [ ] Write `players.json` and `stints.json`, gzipped under 500 KB.
- [ ] Add data tests: no orphan stints, no duplicate stints, known pairs link.
- [ ] Wrap it all in one command: `pnpm data:build`.

### M3 · Game engine (Engine)

- [ ] Load the data and group stints by club for fast teammate lookups.
- [ ] Write a link check that returns the shared club, overlap years and sure/unsure.
- [ ] Write a shortest-path search (BFS) over sure links.
- [ ] Write the hint generator from the chain's current last player.
- [ ] Write the game state: chain, wrong guesses, hints, win, loss, give up.
- [ ] Write scoring against par, including Birdie.
- [ ] Write the daily puzzle picker by local date and puzzle number.
- [ ] Unit-test every function and check BFS runs under 5 ms.

### M4 · Puzzle generator (Engine)

- [ ] Pick start and target players from the top \~500 by fame.
- [ ] Keep only pairs with a par of 3 or 4.
- [ ] Block any start or target player used in the last 30 days.
- [ ] Add at least one cross-era puzzle each week.
- [ ] Generate 365 days into `puzzles.json`.
- [ ] Add a review script that prints the next 30 puzzles with their best paths.

### M5 · Core game screen (UI)

- [ ] Set up a Vite + React + TypeScript app, mobile-first.
- [ ] Show the start player, the target player and the chain between them.
- [ ] Add a search box with typo- and accent-tolerant autocomplete.
- [ ] Show nationality, years active and main clubs in each search result.
- [ ] On each added player, show the shared club and years, or a wrong-guess shake.
- [ ] Show remaining wrong guesses and links used.
- [ ] Add a remove-last-player button.
- [ ] Add a two-step hint button.
- [ ] Add a Give up button with a confirm step.
- [ ] Build the win and loss screen with the shortest chain revealed.
- [ ] Save game state locally so a refresh resumes the puzzle.

### M6 · Share and stats (UI)

- [ ] Build the spoiler-free share text.
- [ ] Open the native share sheet with the Web Share API.
- [ ] Add fallback buttons: Copy, WhatsApp, X, Reddit.
- [ ] Build the stats screen: played, win rate, streaks, score spread.
- [ ] Add a how-to-play screen shown on the first visit.
- [ ] Add the countdown to the next puzzle.
- [ ] Add a static Open Graph image and meta tags.

### M7 · Polish and PWA (UI)

- [ ] Make it work offline with a service worker.
- [ ] Add a web app manifest and icons so it installs to the home screen.
- [ ] Link the style guide's ui.css and use only its tokens and components (dark only).
- [ ] Do an accessibility pass: keyboard play, screen reader labels, contrast.
- [ ] Hit a Lighthouse score of 90+ on mobile and pass the style guide check script.
- [ ] Add a footer: data from Wikidata, not affiliated with any club or league.

### M8 · Web launch (UI)

- [ ] Buy the domain and deploy to Cloudflare Pages.
- [x] Add Cloudflare Web Analytics (cookieless) to count daily players. Website only (`apps/web/src/analytics.ts`), not in the iPhone app.
- [ ] Add a short privacy page.
- [ ] Soft-launch to friends and fix what breaks in week one.
- [ ] Post in football communities that allow it.
- [ ] Check daily players weekly against the target of 100.

### M9 · v1.1 features (Engine + UI)

- [ ] Add Endless Mode with random pairs from the generator.
- [ ] Add Endless filters: Top Stars and Cross-Era.
- [ ] Add an archive to play past daily puzzles.
- [ ] Automate the data refresh after each transfer window.

### M10 · iOS app (App)

- [ ] Add Capacitor and generate the iOS project from the web app.
- [ ] Switch sharing to the Capacitor Share plugin.
- [ ] Switch storage to Capacitor Preferences.
- [ ] Add an opt-in daily reminder notification.
- [ ] Add haptics on correct and wrong guesses.
- [ ] Add the app icon and launch screen.
- [ ] Test on a real iPhone, including airplane mode.
- [ ] Set up universal links so shared links open the app.
- [ ] Set up App Store Connect: listing, screenshots, privacy label "no data collected".
- [ ] Run a TestFlight beta with friends.
- [ ] Submit for review, listing the native features in the review notes.

### M11 · Android app (App)

- [ ] Add the Android platform with Capacitor.
- [ ] Reuse the native platform layer: Share, Preferences, Local Notifications, Haptics.
- [ ] Add the adaptive app icon and splash screen.
- [ ] Set up Android App Links so shared links open the app.
- [ ] Test on a real Android phone, including airplane mode.
- [ ] Set up Google Play Console: listing, screenshots, Data safety form "no data collected".
- [ ] Run an internal test track with friends.
- [ ] Release to production.

## Working rules for Claude Code

- Work one milestone at a time, in order. Stop at the end of each one for review.
- Start each milestone on a new branch off `main`.
- Never commit, push, open a PR or merge without showing the exact change and getting a yes.
- Every engine function ships with unit tests. A milestone is done only when CI is green.
- At the end of each milestone, report: what changed, test results, a manual check done, and open questions.
- Don't add a backend, accounts, ads, trackers, crests, logos or player photos.
- Keep the repo and README about the game only.
