/**
 * TILT-ee relay: the browser posts one message here and this calls Gemini with the key kept
 * server-side (Netlify environment variable GEMINI_API_KEY). No history is kept.
 *
 * Code-side guards that back up the rules in ../tiltee/prompt.ts:
 * - same-site origin only; POST only; size caps (core.parseRequest)
 * - rate limits per visitor and for the whole site (rule 10, and to protect the free quota
 *   from floods or distributed spam); a one-minute cool-down after a flagged message (rule 5)
 * - flagged replies are swapped for a fixed refusal and logged, without the message text
 * - no tools are sent to Gemini, so it can only read and reply (rule 6)
 * - attached widget data is fenced as untrusted data (rule 8)
 * - short timeout and friendly fallbacks when Gemini's free quota is used up
 */
import { FALLBACK, finishReply, geminiBody, originAllowed, parseRequest, RateLimiter, replyText } from '../tiltee/core';
import { systemPrompt } from '../tiltee/prompt';

declare const process: { env: Record<string, string | undefined> };

/** Live web search (Gemini's Google Search tool) stays off. Turning it on would need the
 * "Search suggestions" display that Google's grounding terms require in the chat UI. */
const WEB_SEARCH = false;
const SYSTEM_PROMPT = systemPrompt({ webSearch: WEB_SEARCH });

/** Per visitor (IP), per function instance. */
const perVisitor = new RateLimiter([{ ms: 60_000, max: 6 }, { ms: 3_600_000, max: 30 }, { ms: 86_400_000, max: 80 }]);
/** Whole site, per function instance: a ceiling against many visitors (or IPs) at once. */
const perSite = new RateLimiter([{ ms: 60_000, max: 30 }, { ms: 86_400_000, max: 600 }]);
const FLAG_COOLDOWN_MS = 60_000;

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

  const ip = context.ip ?? req.headers.get('x-nf-client-connection-ip') ?? 'unknown';
  if (perVisitor.isBlocked(ip)) return json({ reply: FALLBACK.cooldown, fallback: true }, 429);
  if (!perVisitor.take(ip)) return json({ reply: FALLBACK.busy, fallback: true }, 429);
  if (!perSite.take('site')) return json({ reply: FALLBACK.overloaded, fallback: true }, 429);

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
      console.warn('tiltee: gemini status', res.status);
      return json({ reply: FALLBACK.error, fallback: true });
    }
    const text = replyText(await res.json());
    if (!text) return json({ reply: FALLBACK.blocked, fallback: true });
    const out = finishReply(text);
    if (out.flagged) {
      perVisitor.block(ip, FLAG_COOLDOWN_MS);
      console.warn('tiltee: flagged message (abusive or violent); visitor paused for 60 s');
      return json({ reply: out.reply, flagged: true, fallback: true });
    }
    return json({ reply: out.reply });
  } catch (err) {
    console.warn('tiltee: gemini call failed', (err as Error).name);
    return json({ reply: FALLBACK.error, fallback: true });
  } finally {
    clearTimeout(timer);
  }
};

export const config = { path: '/api/tiltee' };
