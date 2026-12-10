# Can You Link Them?

A free, offline daily football puzzle: connect two famous players through a chain of club teammates, in as few links as possible.

## Repo layout

- `packages/engine` — game logic in plain TypeScript (no UI code).
- `pipeline` — builds the data pack from Wikidata.
- `apps/web` — the website.

## Run it

Needs Node 22.12+ and pnpm 10.

```sh
pnpm install
pnpm check   # lint, format check, type check, tests
pnpm test    # tests only
```

See the build plan in [docs/plan.md](docs/plan.md). Licensed under MIT.
