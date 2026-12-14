# Can You Link Them? — Build Plan

Dec 9, 2026 · @Shubham Banthia

## Overview

Can You Link Them? is a free, ad-free daily football puzzle: connect two famous players through a chain of club teammates, in as few links as possible. It ships as a web app first and an iOS app second.

**How it plays.** Everyone gets the same two players each day, for example Erling Haaland and Thierry Henry. You add players one at a time. Each new player must have played at the same club, at the same time, as the player before. You win when the chain reaches the target. Your score is your number of links compared to par, the shortest possible chain.

**Who it's for.** Football fans who like Wordle-style daily games and want to share a score in a group chat.

**Hard constraints**

- No backend. All data and puzzles ship with the app and work offline.
- No ads, no accounts, no paywalls, no tracking beyond cookieless page-view analytics.
- No club crests, logos or player photos. Player names and club names as plain text only.
- Data comes from Wikidata (CC0). No Transfermarkt or other scraped data.
- One shared engine powers both the web app and the iOS app. All UI follows the style guide at github.com/sbanthia92/Style-guide: read its CLAUDE.md, link ui.css, use only its tokens, and pass its check script.
- v1 ships in about 2 weeks: daily puzzle, search, link checks, hints, share card, stats.

## Decisions (Dec 12, 2026)

These replace anything below that disagrees with them.

1. **Teammate rule (final, Dec 13):** teammates = appeared for the same club in the same season. Top 5 leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1), 2010-11 onward; national teams never count. Built from API-Football season player lists (1+ appearance), refreshed weekly by the "Data teammates" job. Every pair is a sure yes or no.
2. **Every link must be sure.** The game never answers "can't confirm". Unsure pairs are settled before launch or left out.
3. **One-time clean list:** API-Football line-ups settle pairs from about 2005 on (to be confirmed by the coverage check). Older pairs: an AI agent finds a match source offline, and the owner approves.
4. **Answer checking (open):** check the whole chain once at submit with 1 lifeline and 1 hint, or another option the owner proposed. Not decided yet; the engine API change needs a yes.
5. **Weekly refresh:** a GitHub Actions job pulls new API-Football line-ups; AI only for player reports and odd cases.
6. **On-device data:** the game ships only linked pairs plus a small player list. The weekly job publishes a versioned data file; the web game and the app download a newer one in the background. No app store update needed.
7. **No live AI judge.** AI is used only offline, at build time.
8. **Daily puzzle:** one puzzle a day, the same for everyone (this is what makes sharing work).
9. **Demo:** a fixed set of 5 puzzles, the same for everyone, playable once. Results are saved on the device only (clearing browser data resets it, which is fine for a demo). Unlimited practice mode waits for v1.1, and only if players ask.

## Game rules

One puzzle a day, par 3 or 4, up to 6 links, 3 wrong guesses, 2 hints.

**What counts as a link**

- Two players link if both had a senior stint at the same club and their dates overlap.
- Club links only in v1. National teams are off because they make most puzzles 1 or 2 links long and their squad dates are fuzzy.
- Loans count. Youth, reserve and B teams do not.
- A **sure** link has overlapping exact dates. An **unsure** link only overlaps by year.
- Players can use unsure links; the game labels them "likely teammates". Par never uses them.
- A player can appear only once in a chain.

**Playing a puzzle**

- The start and target players are fixed. You build the chain from the start player.
- You type a player. If they link to the last player in your chain, they are added and the shared club and years are shown.
- If they don't link, it's a wrong guess and they are not added.
- You can remove the last player in your chain at any time, for free.
- The puzzle is solved when your last player links to the target.

**Search**

- Every player in the pool (\~5,000) is searchable, not just valid teammates, so search never gives the answer away.
- Results start after 2 letters and show the top 6 matches.
- Ranked by match quality first, then by fame.

**Limits and scoring**

- Up to 6 links per chain and 3 wrong guesses per puzzle.
- Score = links used compared to par: Par, +1, +2.
- Beating par is possible only through an unsure link and scores as a Birdie (−1).
- Hints do not change the score. They show on the share card.

**When you don't get it**

- You lose on the 3rd wrong guess, when the chain reaches 6 links without the target, or when you tap Give up.
- After a loss the game shows one shortest chain, with each club and years.
- A loss resets your streak. You can still share a result card.

**Hints**

- 2 hints per puzzle, always based on where your chain ends right now.
- To pick the hint: find every next player on some shortest sure path to the target, then take the most famous one. Same pick for everyone on a given day.
- Hint 1 names that player's link club and years, for example "Try a Manchester City teammate from 2015–2017".
- Hint 2 stays on the same player and adds his initials, nationality and position. Any other valid player from that club still counts.
- Hints use sure links only.
- If the chain changes after a hint, the next hint starts again from the new last player.

**Daily reset and stats**

- A new puzzle unlocks at local midnight. The puzzle number counts days since launch.
- A countdown shows the time to the next puzzle.
- Stats kept on the device: games played, win rate, current and best streak, score spread (Birdie, Par, +1, +2, lost).

## Player pool and puzzle generation

About 5,000 well-known players from 1990 to today, pulled from Wikidata. Daily puzzles are pre-generated, checked by hand and bundled with the app.

**Source data**

- Pull every male footballer with club stints (Wikidata property P54) and start/end dates, 1990 onward.
- Keep date precision: day, month or year. It decides sure vs unsure links.
- Drop youth, reserve, B teams and age-group national teams. Keep loans.
- Merge clubs that were renamed or appear twice in Wikidata.

**Choosing the pool**

- Fame score = the number of Wikipedia language editions that have a page on the player.
- Pool = top \~5,000 by fame score who played in a top-flight league.
- Search and par use the same pool, so par never depends on a player nobody can find.
- Store stints, not teammate pairs: player, club, start, end. About 40k rows, target under 500 KB gzipped.

**Making daily puzzles**

- Start and target players come from the top \~500 by fame, so both are names people know.
- Keep only pairs whose shortest sure path is 3 or 4 links.
- Don't reuse a start or target player within 30 days.
- At least one cross-era puzzle a week (one player active before 2005, one after 2015).
- Generate 365 days at a time into one puzzle file. A review script lists the next 30 for a manual check.
- Re-run the pipeline after each transfer window (February and September) and ship a data update.

## Sharing

One Share button opens the phone's own share sheet, so WhatsApp, iMessage, X, Reddit, Instagram and the rest all work. Direct buttons are the fallback.

**Share text (spoiler-free, no player names)**

```
Can You Link Them? #42 — 4 links (Par 3, +1)
🟩🟩🟨🟩  💡1  ❌1
[link to today's puzzle]
```

- One square per link: green = sure link, yellow = unsure link.
- Bulb = hints used. Cross = wrong guesses. A loss shows a red square row and "X/6".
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
- [ ] Add Cloudflare Web Analytics (cookieless) to count daily players.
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
