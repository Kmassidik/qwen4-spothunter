# SpotHunter

Viral food spots on a personal map. Drop pins for restaurants and food stalls
you see in videos, tag them wishlist/tried or favorite, find food near you,
and share a place with its video link. Local-first: no account, no telemetry,
no cloud — your data lives in your browser (IndexedDB).

## Status

`building` — v0 per `SPEC.md`.

## Stack

| Layer | Choice |
| --- | --- |
| Language/framework | TypeScript, React 19, Vite 6 |
| Map | MapLibre GL + OpenStreetMap raster tiles |
| Storage | browser IndexedDB (via `idb`) |
| Offline | PWA (vite-plugin-pwa, Workbox) — app shell cached |
| Deploy | Docker image (nginx-alpine), nix dev shell |

## Dependencies (and why)

| Dep | Why |
| --- | --- |
| react / react-dom | UI |
| maplibre-gl | vector-capable map renderer, OSM tiles |
| idb | typed, promise-based IndexedDB wrapper |
| vite-plugin-pwa | manifest, service worker, share target |
| vitest + @testing-library | unit/integration tests |
| @playwright/test | E2E happy path |
| eslint + typescript-eslint | lint |

## Commands

```bash
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun test          # unit + integration (vitest)
bun run test:e2e  # E2E happy path (playwright, needs dist/ built)
bun run dev       # dev server
bun run build     # production build -> dist/
```

## How to run

```bash
bun install --frozen-lockfile
bun run build
docker build -t spothunter:0.1.0 .
docker run -d --name spothunter -p 8080:80 spothunter:0.1.0
# open http://localhost:8080
```

Or for development: `bun run dev`.

## Notes

- Share-target is registered in the PWA manifest: sharing a link to the app
  from a phone pre-fills the add form.
- Map tiles require network at runtime; core app (list, pins, tags) works
  offline after first load.
- All user data stays in IndexedDB on this device. Nothing leaves it unless
  you share a spot's link yourself.