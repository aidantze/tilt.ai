/** Where the pipeline's JSON API lives. Override with VITE_DATA_URL (e.g. `/local-api`
 * with `npm run dev:local`, which serves ../pipeline/data/site/api/v1). */
export const DATA_BASE_URL: string = (
  import.meta.env.VITE_DATA_URL || 'https://aidantze.github.io/tilt.ai/api/v1'
).replace(/\/+$/, '');

/** How often to look for a new pipeline run. Runs are hourly; GitHub Pages caches for up
 * to 10 minutes, so meta.json is requested with a cache-busting query. */
export const META_POLL_MS = 5 * 60 * 1000;

/** Data older than this gets a visible warning (hourly runs + scheduling delays). */
export const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
