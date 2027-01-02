# Five-a-Side Link

A free daily football puzzle: link two well-known players through 2 or 3 club teammates.

Play it at [fiveasidelink.com](https://fiveasidelink.com) or get the
[iPhone app](https://apps.apple.com/app/five-a-side-link/id6847486384). It works offline, with no accounts and no ads.

## Repo layout

- `packages/engine`: the game rules in plain TypeScript (no UI code, no network).
- `pipeline`: builds the teammate data and the daily puzzles.
- `apps/web`: the website, and the small Cloudflare Worker that serves it.
- `apps/web/ios`: the iPhone app (the website wrapped with Capacitor) and its Home Screen widget.
- `apps/web/android`: the Android app, the same website wrapped the same way. Not on Google Play yet.
- `docs`: how it works (see below).

## Run it

Needs Node 22.12+ and pnpm 10.

```sh
pnpm install
pnpm --filter @cylt/web dev   # the website on your machine
pnpm check                    # lint, format check, type check, tests
pnpm test                     # tests only
```

Puzzle commands:

```sh
pnpm --filter @cylt/pipeline puzzles:review         # the next 30 puzzles, each with an answer
pnpm --filter @cylt/pipeline puzzles                # add 365 more days
pnpm --filter @cylt/pipeline puzzles --fix-broken   # swap only upcoming puzzles that new data broke
```

To test in a browser, add `?admin=on` to the address: you can replay a puzzle and jump between days.
`?admin=off` turns it off. `?news=on` shows the latest "What's new" pop-up, even if you have seen it.

## How it ships

- **Website:** Cloudflare deploys every merge to `main`. Each pull request gets its own preview link.
- **Teammate data:** the "Data teammates" workflow runs once a week and commits a new data file.
- **iPhone test build:** run "iOS app to TestFlight" by hand.
- **Android test build:** the "Android test app" workflow builds an installable APK and takes screenshots on an
  emulator. It runs on pull requests that touch the Android app, or by hand.
- **Google Play build:** run "Android app for Google Play" by hand, then upload the bundle in Play Console. Raise
  `versionName` in `apps/web/android/app/build.gradle` first, to match the iPhone version.
- **App Store release:** started by hand, never on a merge. In this order:
  1. Raise the app version (`MARKETING_VERSION` in the Xcode project), and add the version to
     `apps/web/src/releases.ts`. Test it with an iPhone test build.
  2. When it is time to send it to Apple, commit that day's date (Pacific time) for the version in `releases.ts`.
  3. Make a new iPhone build from that commit. The release log is packed inside the build, so an older build won't show
     the date.
  4. Run "Release to App Store" with the new build, on the same day.

## Docs

- [docs/plan.md](docs/plan.md): the rules, how it is built, and what is done or next.
- [docs/data-storage.md](docs/data-storage.md): what we save, where, and for how long.
- [docs/spike.md](docs/spike.md): the first data test (history only).

Licensed under MIT.
