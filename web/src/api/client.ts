import { DATA_BASE_URL } from './config';

export class ApiError extends Error {
  constructor(public readonly path: string, public readonly status: number | null, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

/** URL for an API file. `version` (the file's etag) makes each version a distinct URL, so
 * browser and CDN caches can never serve an old copy of a changed file. */
export function apiUrl(path: string, version?: string, base: string = DATA_BASE_URL): string {
  const url = `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  return version ? `${url}?v=${encodeURIComponent(version)}` : url;
}

export async function fetchJson<T>(path: string, version?: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path, version), { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(path, null, `Network error loading ${path}`);
  }
  if (!res.ok) throw new ApiError(path, res.status, `HTTP ${res.status} loading ${path}`);
  return (await res.json()) as T;
}
