import { describe, expect, it } from 'vitest';
import { geminiBody, LIMITS, originAllowed, parseRequest, RateLimiter, replyText } from './core';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('parseRequest', () => {
  it('accepts a message and trims it', () => {
    expect(parseRequest({ message: '  hi  ' })).toEqual({ ok: true, value: { message: 'hi' } });
  });
  it('rejects empty, oversized or wrongly typed input', () => {
    expect(parseRequest(null).ok).toBe(false);
    expect(parseRequest({ message: ' ' }).ok).toBe(false);
    expect(parseRequest({ message: 'x'.repeat(LIMITS.messageChars + 1) }).ok).toBe(false);
    expect(parseRequest({ message: 'hi', image: 'https://evil.example/x.png' }).ok).toBe(false);
    expect(parseRequest({ message: 'hi', image: 'data:image/svg+xml;base64,AAAA' }).ok).toBe(false);
    expect(parseRequest({ message: 'hi', image: `data:image/png;base64,${'A'.repeat(LIMITS.imageBytes)}` }).ok).toBe(false);
    expect(parseRequest({ message: 'hi', data: { big: 'x'.repeat(LIMITS.dataChars) } }).ok).toBe(false);
  });
  it('keeps a widget image, data and a capped source', () => {
    const r = parseRequest({ message: 'Summarise this widget.', image: PNG, data: { a: 1 }, source: 's'.repeat(500) });
    expect(r.ok && r.value.image).toBe(PNG);
    expect(r.ok && r.value.source?.length).toBe(LIMITS.sourceChars);
  });
});

it('geminiBody sends one user turn with the system prompt, data and image', () => {
  const body = geminiBody({ message: 'Summarise', source: 'Top movers', data: { x: 1 }, image: PNG }, 'SYS');
  expect(body.systemInstruction.parts[0].text).toBe('SYS');
  expect(body.contents).toHaveLength(1);
  const parts = body.contents[0].parts as { text?: string; inline_data?: { mime_type: string; data: string } }[];
  expect(parts[0].text).toContain('Top movers');
  expect(parts[0].text).toContain('{"x":1}');
  expect(parts[1].inline_data).toEqual({ mime_type: 'image/png', data: 'iVBORw0KGgo=' });
});

it('replyText joins parts and returns null when there is nothing', () => {
  expect(replyText({ candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'there' }] } }] })).toBe('Hello there');
  expect(replyText({ candidates: [{ finishReason: 'SAFETY' }] })).toBeNull();
  expect(replyText({})).toBeNull();
});

it('RateLimiter enforces every window', () => {
  const rl = new RateLimiter([{ ms: 60_000, max: 2 }, { ms: 86_400_000, max: 3 }]);
  expect([rl.take('a', 0), rl.take('a', 1), rl.take('a', 2)]).toEqual([true, true, false]);
  expect(rl.take('b', 2)).toBe(true);
  expect(rl.take('a', 61_000)).toBe(true);
  expect(rl.take('a', 122_000)).toBe(false); // daily cap of 3 reached
});

describe('originAllowed', () => {
  const site = ['https://tiltai.netlify.app'];
  it('allows the site, its deploy previews and local dev', () => {
    expect(originAllowed('https://tiltai.netlify.app', site)).toBe(true);
    expect(originAllowed('https://deploy-preview-12--tiltai.netlify.app', site)).toBe(true);
    expect(originAllowed('http://localhost:8888', site)).toBe(true);
  });
  it('blocks other sites and missing origins', () => {
    expect(originAllowed('https://evil.example', site)).toBe(false);
    expect(originAllowed('https://tiltai.netlify.app.evil.example', site)).toBe(false);
    expect(originAllowed(null, site)).toBe(false);
  });
});
