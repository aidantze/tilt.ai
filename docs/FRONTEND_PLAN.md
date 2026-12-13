# Frontend plan

The React app (`web/`, deployed by Netlify) becomes a live dashboard that reads the JSON
API published by the pipeline (`api/v1` on GitHub Pages). This plan turns the frontend brief
into six PRs, built in dependency order. Expect it to change; update this file with it.

"Placeholder" in this plan means a control or text that looks real but does nothing (or is
made up). Login is fake: any email and password work, and the 2-step code is `123456`.

## Constraints

- **Spend nothing.** Only free, open-source libraries. Any new hosted piece (the TILT-ee
  relay) is checked against its free-plan limits before it is built.
- **Never break the backend.** Pipeline changes are additive (new files or fields), versioned
  in `schema/`, and behind the required `pipeline` and `web` CI checks.
- **Few deploys.** Every merge to `main` that touches `web/` is a Netlify production deploy,
  so work lands in a handful of reviewable PRs.

## Decisions that change the brief

1. **Article page shows a summary, not the full article.** The free news plan returns a
   title, description and a short excerpt, and republishing publishers' articles would break
   their copyright and the provider's terms. The page shows title, image, source, date,
   description, sentiment breakdown (VADER, HF model, combined), tagged coins with their
   price moves, a "Read the full article on {source}" button, and related articles.
2. **TILT-ee talks to Gemini through a server-side relay** (a Netlify Function), never from
   the browser, so the key isn't public. It is rate limited and size capped; without billing
   Gemini can't charge, and a used-up quota shows a friendly fallback reply.
3. **News search covers 180 days.** The pipeline will also export a compact
   `news/index.json` (title, source, date, sentiment, coins, image) because
   `news/latest.json` holds only the newest 200.
4. **Strategy news** shows news about the coins a strategy currently holds (labelled as such);
   the models themselves are never in the news. Search still offers "Search news for X".
5. **Price chart:** candlesticks for coins with Kraken candles; an area chart for coins with
   close-only history. Ranges 7D / 1M / 3M / 1Y.

## PRs

| PR | Scope |
|---|---|
| **6 Foundations** | TanStack Query data layer, `meta.json` polling with etags, "updated X ago" and a stale-data warning. Design tokens for light / dark (dark grey) / grayscale. Prototype banner with ✕. Fake auth context; darker header when logged in. Shimmer skeletons. ECharts base with themes and PNG export. TypeScript for new code with types generated from `schema/`; Vitest. Routes: one `/news`, `/register`, `/about`, `/settings`. |
| **7a Public pages and accounts** | Home feature sections, About, Login (field checks) → 2-step code (prefilled, auto-advance, paste) → Register (all fields + terms). Settings: Account + Danger Zone modal, Theme previews + light/dark, Notifications. |
| **7b Widgets and Dashboard** | Widget catalogue (all old charts/tables rebuilt from live data, plus top news, coin table, movers, gauge, AI summary). Widget chrome: ⋯ menu (PNG, ask TILT-ee, copy CSV, placeholders), click to expand. Logged-out fixed dashboard; logged-in Edit mode (react-grid-layout: drag, resize, push aside, delete, + Add widget modal, 8→2 columns, long-press on touch). Global search. Subtle first-load animation (off with reduced motion). |
| **7c Prices, Strategies, News** | Prices: search, big price, market chart, fixed widgets, coin news. Strategies: compare all, search highlights one. News: magazine grid with featured cards, 180-day search, article page. Pipeline: `news/index.json`. |
| **8 TILT-ee** | Bird button (logged in, not on Settings), non-blocking chat panel, welcome message, typing dots, no memory, "Summarise this widget", Netlify Function relay, daily Gemini summary in the pipeline. Guardrail prompts supplied by the owner. |
| **9 Polish and accessibility** | Remove Cloudinary images and mock data, axe/Lighthouse pass (contrast, keyboard, focus traps, labels), lazy-load charts per page, README. |

## Status

- PRs 6, 7a, 7b and 7c merged.
- PR 7a: login → 2-step code → Register, Home, About and Settings. Register also requires the
  email and password confirmations to match (shown inline). Placeholder buttons show a short
  "placeholder in this prototype" message instead of doing nothing silently.
- PR 7b: 22 widgets from live data (the old static charts plus top news, gauge, breadth,
  coin table, AI summary). ⋯ menu: full screen, ask TILT-ee (wired in PR 8), PNG, CSV, copy
  data, about. Logged-in dashboard edits in memory; header search. No pipeline changes needed:
  monthly returns and distributions are computed from the existing equity curves.
- PR 7c: Prices (coin search, big price, Kraken candles or CoinGecko area chart with volume,
  7D/1M/3M/1Y, stats, fear and greed, coin news, sentiment and risk widgets), Strategies
  (all four compared, a card or `?highlight=` greys out the others on every chart, news about
  the coins the models hold), News (magazine grid, topic chips, search over 180 days via `?q=`)
  and the article page (summary, sentiment breakdown, coins with moves since the story,
  related stories, copy link; no full text). Pipeline adds `news/index.json` (schema 1.1.0,
  additive): every stored article, compact. Until a pipeline run publishes it, the site falls
  back to the newest 200 from `news/latest.json` and says so. Old .jsx pages removed.
- PR 8: TILT-ee (bird button when logged in, not on Settings; chat panel that doesn't block
  the page; typing dots; no memory; "Ask TILT-ee to summarise" sends a small JPEG of the
  widget plus its data) through the `/api/tiltee` Netlify Function, and the optional daily
  Gemini summary in the pipeline. Also: dark mode by default, "Data updated X ago", article
  Back returns to the previous page, price chart ⋯ menu (full screen, PNG, OHLCV CSV, copy,
  ask TILT-ee), calendar-based ranges with YTD, strategy colours when highlighted, level
  default dashboard rows, slightly blurred home hero.
- After PR 8: Contact Us page (form placeholder, OpenStreetMap), header lists every page with
  locks on Prices/Strategies when logged out, red/green swap in Settings, Prices layout
  tweaks, backup pipeline scheduler (Netlify).
- Phase 9 cleanup: no Cloudinary or mock data left; README rewritten.

## Turning on TILT-ee and the AI summary (owner)

Nothing calls Gemini until you do these. First confirm the key's Google project is on the
free tier: aistudio.google.com → API keys → the key's project shows **Free** (no billing
account linked). With billing on, every call is charged.

1. **Chat:** Netlify → the site → Project configuration → Environment variables → add
   `GEMINI_API_KEY` (scope: Functions). Optional: `GEMINI_MODEL`. Redeploy.
2. **Daily summary:** GitHub → repo Settings → Secrets and variables → Actions →
   Variables → New repository variable `TILT_GEMINI_SUMMARY` = `1`.
3. **Guardrails:** edit `web/netlify/tiltee/prompt.ts`.

## Turning on the backup pipeline scheduler (owner)

GitHub's own schedule can skip runs for hours. Netlify can start the pipeline every hour
instead (free; a scheduled function uses a tiny share of the monthly credits).

1. GitHub → your avatar → Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens** → Generate new token.
   - Name: `tilt-pipeline-scheduler`. Expiration: up to 1 year (set a reminder to renew).
   - Repository access: **Only select repositories** → `tilt.ai`.
   - Permissions → Repository permissions → **Actions: Read and write**. Leave everything
     else at "No access".
2. Netlify → the site → Project configuration → Environment variables → add
   `PIPELINE_DISPATCH_TOKEN` with that token, scope **Functions**. Redeploy.
3. Check: Netlify → Logs → Functions → `pipeline-hourly` shows "Dispatched hourly run" at
   :23 each hour (or press **Run now**), and GitHub → Actions → Pipeline shows the run.

## Behaviour notes

- Logged-in state lives in session storage (survives navigation and reload in a tab); the
  dashboard layout lives in memory and resets on reload. Theme choice is remembered.
- Logged out: Dashboard (basic, fixed), News, About. Logged in: Dashboard (customisable),
  Prices, Strategies, News, About, Settings.
- Loading states are shimmer boxes; animations respect `prefers-reduced-motion`.
- Widgets come from one catalogue, so adding or changing a widget is a small change.
- Prices and Strategies reuse the catalogue widgets in a fixed layout (`WidgetPanel`), so they
  keep the ⋯ menu and full-screen view.
- The price chart has no in-chart zoom: ECharts' zoom captured the page's scroll wheel. The
  range buttons cover it.
