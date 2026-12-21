# Phuket Dashboard — Governor's War Room

## Live URL
https://phuket.nonarkara.org (GitHub Pages — static export)
Repo: https://github.com/Nonarkara/phuket-dashboard

## Stack
Next.js 16.5.3 + React 19.2.3 + TypeScript
Deck.gl 9 + MapLibre GL 5 (stay on 5.x: 6.x draws a blank basemap)
PostgreSQL + PostGIS + Python ingestion
Tailwind CSS v4
**Node.js 22.x required** (`engines.node: "22.x"`; Wrangler no longer runs on 20)

## Dev
```bash
npm run dev          # localhost:3000, webpack mode, WATCHPACK_POLLING=true
npm run dev:3001     # Same on port 3001
npm run build        # Production build (webpack)
```

## Deploy — GitHub Pages (primary, automated)
CI runs `npm run build:static` → uploads `./out/` to GitHub Pages on push to main.
```bash
# Manual trigger:
gh workflow run "Deploy to GitHub Pages" -R Nonarkara/phuket-dashboard

# Or build locally:
npm run build:static   # → out/  (base path: /phuket-dashboard)
```

## Deploy — Cloudflare Workers (alternative)
```bash
npm run build:cf     # @opennextjs/cloudflare build → .open-next/
npm run deploy:cf    # build + wrangler deploy (the live API behind phuket.nonarkara.org)
npm run deploy:ingest # the news collector Worker (cron, every 15 minutes)
# CF Workers API base: https://phuket-dashboard.drnon.workers.dev
```

## Run on the Mac Studio, 24/7
`ops/studio.sh install | update | status | stop`. Guide: `docs/STUDIO.md`.

## Checks
`npm run check` runs types, lint, and the offline tests. CI runs it before every Pages deploy.

## Lopburi
lopburi.nonarkara.org is served from its own repo, `Nonarkara/lopburi-dashboard`. Never deploy it from here.

## Env Vars
File: `shared/.secrets-backup/dashboards_phuket-dashboard_.env`
- `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` — Mapbox basemap
- `DATABASE_URL` — PostgreSQL+PostGIS connection string
- `FIRMS_KEY` — NASA FIRMS fire data
- `REFERENCE_DASHBOARD_URL` — optional external data feed
- `OPENAI_API_KEY` + `OPENAI_MODEL` — AI headline summaries (optional)

## Database
```bash
./scripts/setup-db.sh   # Init schema
# Or: run db/schema.sql directly in your PostgreSQL console
```

## Key Source Paths
- `src/app/` — App Router, WarRoomApp entry component
- `src/components/` — 12 subdirectories
- `src/lib/` — 44 files (AI narrative, dashboard architecture)
- `src/modules/` — 10 feature modules
- `ingestion/` — Python scripts (market, fire, rainfall, mobility)

## Notes
- Cloned from dashboards/geopolitics — shares architecture and component patterns.
- Static export uses NO basePath. `phuket.nonarkara.org` is a custom-domain Pages site served at root; `NEXT_PUBLIC_BASE_PATH=""`. (basePath `/phuket-dashboard` was WRONG and caused a CSS-404 outage — fixed 2026-05-28.)
- `scripts/static-export.mjs` runs a preflight: fails the build if any non-route file imports from `src/app/api/*/route`. Shared types go in `src/types/`.
- WATCHPACK_POLLING=true is required in dev for file system watch.
- next.config.mjs: Deck.gl/luma.gl all explicitly transpiled.

## 3D map + ML capacities (added 2026-05-28)
- **3D terrain** (`BorderMap.tsx` `applyBuilding3DLayer`): AWS Terrarium DEM + MapLibre `setTerrain` (exaggeration 1.4) + hillshade + sky/fog/light + OpenFreeMap building extrusion. All gated on the 2D/3D `View` toggle. deck.gl layers do NOT drape on MapLibre terrain — terrain-coupled features (hillshade, blackspots) are MapLibre layers.
- **Accident blackspots** (`src/data/phuket-blackspots.ts`): curated THAIRSC-corridor points (Patong Hill / Route 4029 "death descent", etc.), drawn as MapLibre circles so they sit on the slope. Each carries REAL `slopeDeg/slopePct/elevationM` from SRTM 30 m (`scripts/blackspot-slopes.mjs`). Click → **The Slope Story** (see below).
- **The Slope Story** (`src/components/Map/CorridorRiskReveal.tsx`) — THE signature analytical moment. Click a blackspot → camera flies to it in 3D + a card states the chain (Four Noble Truths): THE SLOPE (SRTM grade) → THE TOLL (THAIRSC corridor deaths) → TONIGHT (TimesFM peak) → WHY → ACT. Fuses terrain + crash data + forecast into one insight. Full design record: `docs/SLOPE-STORY.md`. **Do not remove or flatten** — it is the keystone.
- **AlphaEarth urban fabric** (overlay "Urban fabric"): `python3 scripts/alphaearth-urban-fabric.py` → `public/data/phuket-urban-fabric.geojson` (k-means land-cover, 2025 embedding). GEE already authenticated.
- **AlphaEarth Risk Twins** (overlay "Risk twins" + Slope Story card row): `python3 scripts/alphaearth-risk-twins.py` → `public/data/phuket-risk-twins.geojson` (890 zones). Embedding cosine-similarity to the 5 high-severity blackspots (64-d L2-normalized → dot product = cosine; threshold 0.85; 800 m self-exclusion). "Where else looks like a known death-corridor." Opacity encodes similarity. Refresh annually.
- **TimesFM per-corridor probabilistic forecast** (Slope Story TONIGHT + Governor brief sparkline): precompute (needs Python 3.10+):
  `uv run --python 3.11 --with "timesfm[torch]" --with requests --with numpy python scripts/timesfm-forecast.py`
  → `public/data/phuket-accident-forecast.json` (48h). TimesFM 2.0 500m with REAL quantile bands (riskLow/riskHigh). Now emits a `corridors` map (Patong/Old Town/Airport north) with rain sensitivity `k=0.18·(meanSlopeDeg/8)` — steep corridors amplify rain more (SRTM slope → forecast). Schema is backward-compatible (island top-level unchanged). Open-Meteo forecast API rate-limits (429) → falls back to archive ERA5 + climatology. Live BigQuery `AI.FORECAST` is the documented future path.
