/**
 * TILT-ee relay: the browser posts one message here and this calls Gemini with the key kept
 * server-side (Netlify environment variable GEMINI_API_KEY). No history is kept.
 * Free-plan guards: same-site origin only, size caps, per-IP rate limits, short timeout,
 * and friendly fallback replies when Gemini's free quota is used up.
 */
import { FALLBACK, geminiBody, originAllowed, parseRequest, RateLimiter, replyText } from '../tiltee/core';
import { SYSTEM_PROMPT } from '../tiltee/prompt';

declare const process: { env: Record<string, string | undefined> };

const limiter = new RateLimiter([{ ms: 60_000, max: 6 }, { ms: 86_400_000, max: 80 }]);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default async (req: Request, context: { ip?: string }) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const env = process.env;
  if (!originAllowed(req.headers.get('origin'), [env.URL, env.DEPLOY_PRIME_URL, env.DEPLOY_URL])) {
    return json({ error: 'Not allowed.' }, 403);
  }
  const key = env.GEMINI_API_KEY;
  if (!key) return json({ reply: FALLBACK.offline, fallback: true }, 503);

  if (!limiter.take(context.ip ?? req.headers.get('x-nf-client-connection-ip') ?? 'unknown')) {
    return json({ reply: FALLBACK.busy, fallback: true }, 429);
  }

  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'Expected JSON.' }, 400); }
  const parsed = parseRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(geminiBody(parsed.value, SYSTEM_PROMPT)),
      signal: ctrl.signal,
    });
    if (res.status === 429) return json({ reply: FALLBACK.quota, fallback: true });
    if (!res.ok) {
      console.warn('gemini status', res.status);
      return json({ reply: FALLBACK.error, fallback: true });
    }
    const text = replyText(await res.json());
    return json(text ? { reply: text } : { reply: FALLBACK.blocked, fallback: true });
  } catch (err) {
    console.warn('gemini call failed', (err as Error).name);
    return json({ reply: FALLBACK.error, fallback: true });
  } finally {
    clearTimeout(timer);
  }
};

export const config = { path: '/api/tiltee' };
