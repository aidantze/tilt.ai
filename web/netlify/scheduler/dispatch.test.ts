import { describe, expect, it, vi } from 'vitest';
import { dispatchPipeline, dispatchRequest } from './dispatch';

describe('dispatchRequest', () => {
  it('targets the pipeline workflow on main with auto=true', () => {
    const { url, init } = dispatchRequest('daily', 'tok');
    expect(url).toBe('https://api.github.com/repos/aidantze/tilt.ai/actions/workflows/pipeline.yml/dispatches');
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ ref: 'main', inputs: { job: 'daily', auto: true } });
  });
});

describe('dispatchPipeline', () => {
  it('does nothing without a token', async () => {
    const f = vi.fn();
    const r = await dispatchPipeline('hourly', {}, f as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('reports success on 204 and explains refusals', async () => {
    const ok = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await dispatchPipeline('hourly', { PIPELINE_DISPATCH_TOKEN: 't' }, ok as unknown as typeof fetch))
      .toEqual({ ok: true, status: 204, note: 'Dispatched hourly run.' });
    const bad = vi.fn(async () => new Response('{}', { status: 401 }));
    const r = await dispatchPipeline('hourly', { PIPELINE_DISPATCH_TOKEN: 't' }, bad as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, status: 401 });
    expect(r.note).toMatch(/expired/);
  });

  it('never throws on network errors', async () => {
    const boom = vi.fn(async () => { throw new TypeError('network'); });
    const r = await dispatchPipeline('daily', { PIPELINE_DISPATCH_TOKEN: 't' }, boom as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, status: null });
  });
});
