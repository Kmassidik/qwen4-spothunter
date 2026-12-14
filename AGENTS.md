# AGENTS.md — SpotHunter

App-local contract for any agent working on this app. Root rules always apply.

## What this app is

SpotHunter: viral food spots on a personal map. Manually add pins for food
spots you find (from TikTok/IG videos or elsewhere), attach an optional source
link, tag them wishlist or tried, browse list/map, and export/import JSON.
Local-first, no account, no telemetry.

## Stack

| Layer | Choice |
| --- | --- |
| Language/framework | TypeScript, React 19, Vite 6 |
| Storage | browser IndexedDB |
| Tests | Vitest + Playwright |
| Deploy | Docker (nginx-alpine), nix dev shell |

## Commands (run these, always)

```bash
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun test
bun run test:e2e   # requires `bun run build` first
bun run dev
bun run build && docker build -t spothunter:latest .
```

## Rules specific to this app

- All user data stays in IndexedDB on the device. No cloud, no analytics,
  no third-party scripts (OSM map tiles are the only network call, and only
  when the map view is used).
- Keep scope to `SPEC.md` — out-of-scope items need a spec change first.
- Map view is enhancement-only: list/add/edit/export must work without tiles.

## Current state

v0 built: add/edit/delete spots, wishlist/tried tags, list + map views,
near-me geolocation, paste-link bridge, share-target prefill, JSON
export/import, PWA shell with offline caching. Tests: 73 unit/integration +
3 E2E, all green.