# RouteWise

**Every journey has a better way.**

RouteWise is a multimodal urban mobility intelligence platform comparing public transportation, walking, cycling, and private vehicles across journey duration, transparent fares, and deterministic emissions.

## Architecture Overview

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS + Lucide Icons
- **Mapping:** Google Maps JavaScript API by default when configured, with OpenFreeMap/MapLibre as a fallback
- **Server Layer:** Next.js Route Handlers acting as provider adapters with caching, timeouts, and explicit data freshness states (`LIVE`, `SCHEDULED`, `ESTIMATED`, `USER-INPUT`, `UNAVAILABLE`)
- **Core Modules (`src/lib/`):**
  - `types/mobility.ts` — Provider-independent TypeScript domain models
  - `providers/reclaim.ts` — Reclaim City Transit API adapter (`https://api.reclaim.city/transit/v1`)
  - `providers/gtfs-catalog.ts` — Dynamic GTFS feed catalog & city coverage registry (`https://maps.reclaim.city/gtfs/feeds.json`)
  - `providers/google-routes.ts` — Google Routes API adapter slot (activates in Stage 4)
  - `providers/nominatim.ts` — OpenStreetMap location-search and reverse-geocoding fallback
  - `engines/fare.ts` — Deterministic fuel cost & unavailable-fare safeguards
  - `engines/emissions.ts` — Well-to-wheel illustrative emissions factors & Bus vs. Cars counterfactual model
  - `engines/recommendations.ts` — Deterministic multi-objective scoring engine

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure `NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY` for Google Maps:
   ```bash
   cp .env.example .env.local
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Verify checks:
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```

## API Keys & Privacy

- Restrict the browser key (`NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY`) to your app's HTTP referrers and enable the Google Maps JavaScript API.
- Configure the same browser key in your deployment environment (for example, Vercel) to use Google Maps in production; without it, the app falls back to OpenFreeMap.
- Never commit `.env.local` or paste API keys into chat.
- The server-side key (`GOOGLE_MAPS_API_KEY`) enables Google Routes, Places, and Geocoding APIs and must remain server-only. Location search and reverse geocoding fall back to OpenStreetMap when Google is unavailable.
- No server secret is ever exposed to client bundles.

## Data Sources & Disclaimers

- **Reclaim City Transit API** (`https://api.reclaim.city/docs/`): Read-only, no key, rate limit 120 req/min/IP.
- **OpenStreetMap Nominatim**: Cached, rate-limited fallback for location search and reverse geocoding; results are attributed to OpenStreetMap.
- **India GTFS Feed Catalog** (`https://maps.reclaim.city/gtfs/feeds.json`): Licences and unofficial/community-compiled datasets (such as Chalo-derived Indore and Bhopal bus schedules with unspecified licence) are surfaced transparently on `/cities`.
- **No fabricated data:** Missing fares display `Fare unavailable` (never `₹0`). Schedule-only networks are never labelled `LIVE`.
