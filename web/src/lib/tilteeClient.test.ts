import { afterEach, expect, it, vi } from 'vitest';
import { boldSpans, sendToTiltee, toBlocks, UNREACHABLE } from './tilteeClient';

afterEach(() => vi.unstubAllGlobals());

it('toBlocks splits paragraphs and bullet lists', () => {
  expect(toBlocks('Hello there.\n\n- one\n- two\nAfter')).toEqual([
    { kind: 'p', text: 'Hello there.' }, { kind: 'ul', items: ['one', 'two'] }, { kind: 'p', text: 'After' },
  ]);
  expect(toBlocks('1. first\n2) second')).toEqual([{ kind: 'ul', items: ['first', 'second'] }]);
});

it('boldSpans marks **bold** text', () => {
  expect(boldSpans('a **b** c')).toEqual([{ text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c', bold: false }]);
});

it('sends only the current message and returns the reply', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ reply: 'Hi!' })));
  vi.stubGlobal('fetch', fetch);
  expect(await sendToTiltee({ prompt: 'hello', source: 'Gauge' })).toEqual({ reply: 'Hi!', fallback: false });
  const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
  expect(body).toEqual({ message: 'hello', source: 'Gauge' });
});

it('falls back to a friendly line when the relay is missing or down', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>404</html>', { status: 404 })));
  expect(await sendToTiltee({ prompt: 'x' })).toEqual({ reply: UNREACHABLE, fallback: true });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
  expect((await sendToTiltee({ prompt: 'x' })).fallback).toBe(true);
});
