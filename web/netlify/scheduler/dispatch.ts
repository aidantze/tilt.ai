/**
 * External scheduler for the data pipeline. GitHub's own cron is best-effort and can skip
 * runs for hours, so Netlify scheduled functions (pipeline-hourly / pipeline-daily) also ask
 * GitHub to start the Pipeline workflow. The workflow skips a run if that slot already ran,
 * so both schedulers firing is harmless.
 *
 * Needs the Netlify environment variable PIPELINE_DISPATCH_TOKEN: a fine-grained GitHub token
 * for this repository only, with "Actions: Read and write" and nothing else. Without it the
 * functions log a note and do nothing.
 */

export type PipelineJob = 'hourly' | 'daily';

export const DEFAULT_REPO = 'aidantze/tilt.ai';
export const WORKFLOW_FILE = 'pipeline.yml';

/** The workflow_dispatch request for a job. */
export function dispatchRequest(job: PipelineJob, token: string, repo = DEFAULT_REPO) {
  return {
    url: `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
    init: {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        'user-agent': 'tilt-pipeline-scheduler',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ref: 'main', inputs: { job, auto: true } }),
    } satisfies RequestInit,
  };
}

export type DispatchResult = { ok: boolean; status: number | null; note: string };

/** Starts the workflow. Never throws; the result says what happened (for the function log). */
export async function dispatchPipeline(
  job: PipelineJob,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<DispatchResult> {
  const token = env.PIPELINE_DISPATCH_TOKEN;
  if (!token) return { ok: false, status: null, note: 'PIPELINE_DISPATCH_TOKEN is not set; nothing dispatched.' };
  const { url, init } = dispatchRequest(job, token, env.PIPELINE_REPO || DEFAULT_REPO);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetchImpl(url, { ...init, signal: ctrl.signal });
    // 204 = accepted. 401/403 = bad or expired token, 404 = wrong repo or no Actions access.
    if (res.status === 204) return { ok: true, status: 204, note: `Dispatched ${job} run.` };
    const hint = res.status === 401 ? ' (token invalid or expired)'
      : res.status === 403 || res.status === 404 ? ' (token lacks Actions write on this repo?)' : '';
    return { ok: false, status: res.status, note: `GitHub refused the dispatch: ${res.status}${hint}.` };
  } catch (err) {
    return { ok: false, status: null, note: `Dispatch failed: ${(err as Error).name}.` };
  } finally {
    clearTimeout(timer);
  }
}
