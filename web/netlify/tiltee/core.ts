/** TILT-ee relay logic, kept free of Netlify specifics so it can be unit tested. */

export const LIMITS = {
  messageChars: 1000,
  sourceChars: 120,
  dataChars: 8000,
  imageBytes: 1_500_000, // base64 characters of the PNG data URL
} as const;

export interface RelayRequest {
  message: string;
  /** PNG or JPEG as a data URL. */
  image?: string;
  /** Widget data, already compact. */
  data?: unknown;
  source?: string;
}

export type Parsed = { ok: true; value: RelayRequest } | { ok: false; error: string };

const IMAGE_RE = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/;

/** Checks types and sizes; trims the message. Anything unexpected is rejected. */
export function parseRequest(body: unknown): Parsed {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Expected a JSON object.' };
  const b = body as Record<string, unknown>;
  const message = typeof b.message === 'string' ? b.message.trim() : '';
  if (!message) return { ok: false, error: 'Type a message first.' };
  if (message.length > LIMITS.messageChars) return { ok: false, error: `Messages can be up to ${LIMITS.messageChars} characters.` };
  const out: RelayRequest = { message };
  if (b.source !== undefined) {
    if (typeof b.source !== 'string') return { ok: false, error: 'Bad source.' };
    out.source = b.source.slice(0, LIMITS.sourceChars);
  }
  if (b.image !== undefined && b.image !== null) {
    if (typeof b.image !== 'string' || !IMAGE_RE.test(b.image)) return { ok: false, error: 'Images must be PNG or JPEG.' };
    if (b.image.length > LIMITS.imageBytes) return { ok: false, error: 'That image is too large.' };
    out.image = b.image;
  }
  if (b.data !== undefined && b.data !== null) {
    let text: string;
    try { text = JSON.stringify(b.data); } catch { return { ok: false, error: 'Bad data.' }; }
    if (text.length > LIMITS.dataChars) return { ok: false, error: 'That widget has too much data to send.' };
    out.data = b.data;
  }
  return { ok: true, value: out };
}

/** The generateContent request body: system prompt, then one user turn (no history). */
export function geminiBody(req: RelayRequest, systemPrompt: string) {
  const parts: Record<string, unknown>[] = [];
  let text = req.message;
  if (req.source) text += `\n\n(About the TILT.ai widget “${req.source}”.)`;
  if (req.data !== undefined) text += `\n\nWidget data (JSON):\n${JSON.stringify(req.data)}`;
  parts.push({ text });
  if (req.image) {
    const m = IMAGE_RE.exec(req.image);
    if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  }
  return {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
    ],
  };
}

/** The reply text, or null when Gemini returned nothing usable (blocked, empty). */
export function replyText(json: unknown): string | null {
  const parts = (json as { candidates?: { content?: { parts?: { text?: string }[] } }[] })?.candidates?.[0]?.content?.parts;
  const text = parts?.map((p) => p.text ?? '').join('').trim();
  return text ? text : null;
}

export const FALLBACK = {
  busy: 'I’m getting a lot of questions right now. Please try again in a minute.',
  quota: 'I’ve reached my free daily limit, so I’m resting until tomorrow. The dashboard still has everything you need!',
  error: 'Sorry, I couldn’t answer that just now. Please try again in a moment.',
  blocked: 'I can’t help with that one. Try asking about prices, sentiment or the strategies.',
  offline: 'TILT-ee isn’t set up on this site yet.',
} as const;

/** Sliding-window limits per key (IP). In memory, so per function instance: a speed bump
 * against floods, with Gemini's own free-tier quota as the hard cap. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private windows: { ms: number; max: number }[]) {}

  /** Records a hit and returns true if it's allowed. */
  take(key: string, now = Date.now()): boolean {
    const longest = Math.max(...this.windows.map((w) => w.ms));
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < longest);
    const allowed = this.windows.every((w) => list.filter((t) => now - t < w.ms).length < w.max);
    if (allowed) list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) this.hits.delete(this.hits.keys().next().value as string);
    return allowed;
  }
}

/** Only this site's own pages (production, deploy previews, local dev) may call the relay. */
export function originAllowed(origin: string | null, siteUrls: (string | undefined)[]): boolean {
  if (!origin) return false;
  let host: URL;
  try { host = new URL(origin); } catch { return false; }
  if (host.hostname === 'localhost' || host.hostname === '127.0.0.1') return true;
  return siteUrls.some((u) => {
    if (!u) return false;
    try {
      const site = new URL(u);
      // Deploy previews look like deploy-preview-12--tiltai.netlify.app for site tiltai.netlify.app.
      return host.origin === site.origin || (host.protocol === 'https:' && host.hostname.endsWith(`--${site.hostname}`));
    } catch { return false; }
  });
}
