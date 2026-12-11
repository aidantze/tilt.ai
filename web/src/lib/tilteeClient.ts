/** Talks to the TILT-ee relay (a Netlify Function at /api/tiltee). One message per request:
 * nothing from earlier in the chat is sent. */
import type { TilteeRequest } from './tiltee';

export const WELCOME =
  "Hi! I'm TILT-ee, your friendly crypto market AI assistant! How can I help you today? " +
  'Ask me about prices, sentiment or the strategies, or use “Ask TILT-ee to summarise” on any widget.';

export const UNREACHABLE = 'I can’t be reached right now. Please try again in a little while.';

export async function sendToTiltee(req: TilteeRequest, signal?: AbortSignal): Promise<{ reply: string; fallback: boolean }> {
  let res: Response;
  try {
    res = await fetch('/api/tiltee', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: req.prompt, image: req.image, data: req.data, source: req.source }),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return { reply: UNREACHABLE, fallback: true };
  }
  let body: { reply?: string; error?: string; fallback?: boolean } = {};
  try { body = await res.json(); } catch { /* not JSON, e.g. the dev server's 404 page */ }
  if (body.reply) return { reply: body.reply, fallback: Boolean(body.fallback) };
  if (body.error) return { reply: body.error, fallback: true };
  return { reply: UNREACHABLE, fallback: true };
}

/** Splits a reply into paragraphs and bullet lists, with **bold** spans (rendered as text). */
export type Block = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] };
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    let para: string[] = [];
    let list: string[] = [];
    const flushP = () => { if (para.length) blocks.push({ kind: 'p', text: para.join(' ') }); para = []; };
    const flushL = () => { if (list.length) blocks.push({ kind: 'ul', items: list }); list = []; };
    for (const l of lines) {
      const m = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(l);
      if (m) { flushP(); list.push(m[1]); } else { flushL(); para.push(l); }
    }
    flushP(); flushL();
  }
  return blocks;
}
export function boldSpans(text: string): { text: string; bold: boolean }[] {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => (t.startsWith('**') && t.endsWith('**') && t.length > 4 ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));
}
