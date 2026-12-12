import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Send, X } from 'lucide-react';
import { useAuth } from '../../app/auth';
import { registerTiltee, type TilteeRequest } from '../../lib/tiltee';
import { boldSpans, PACE, paceCheck, sendToTiltee, toBlocks, WELCOME } from '../../lib/tilteeClient';
import TiltBird from '../TiltBird';

interface Msg { id: number; from: 'user' | 'tiltee'; text: string; image?: string; source?: string; fallback?: boolean }

function Rich({ text }: { text: string }) {
  const spans = (t: string) => boldSpans(t).map((s, i) => (s.bold ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>));
  return (
    <>
      {toBlocks(text).map((b, i) => (b.kind === 'p'
        ? <p key={i} className="[&+*]:mt-2">{spans(b.text)}</p>
        : <ul key={i} className="list-disc pl-5 space-y-0.5 [&+*]:mt-2">{b.items.map((it, j) => <li key={j}>{spans(it)}</li>)}</ul>))}
    </>
  );
}

function Typing() {
  return (
    <div className="flex items-end gap-2" role="status" aria-label="TILT-ee is typing">
      <span className="h-7 w-7 shrink-0 rounded-full bg-accent/15 text-accent-fg flex items-center justify-center"><TiltBird size={18} /></span>
      <span className="inline-flex gap-1 rounded-2xl rounded-bl-sm bg-surface-2 px-3 py-2.5">
        {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}
      </span>
    </div>
  );
}

/** Logged-in assistant: a bird button bottom-right that opens a chat panel. The panel doesn't
 * block the page. Every message is sent on its own (no memory); widgets can send a picture
 * and their data through askTiltee(). */
export default function TilteeChat() {
  const { isLoggedIn } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, from: 'tiltee', text: WELCOME }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(1);
  const last = useRef<{ text: string; at: number } | null>(null);
  const pausedUntil = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const visible = isLoggedIn && pathname !== '/settings';

  const send = useCallback(async (req: TilteeRequest) => {
    if (busy) return;
    const blocked = paceCheck(req.prompt + (req.source ?? ''), last.current, pausedUntil.current);
    if (blocked) { setNotice(blocked); return; }
    setNotice(null);
    last.current = { text: req.prompt + (req.source ?? ''), at: Date.now() };
    setMsgs((m) => [...m, { id: seq.current++, from: 'user', text: req.prompt, image: req.image, source: req.source }]);
    setBusy(true);
    try {
      const { reply, fallback, flagged } = await sendToTiltee(req);
      if (flagged) pausedUntil.current = Date.now() + PACE.flaggedPauseMs;
      setMsgs((m) => [...m, { id: seq.current++, from: 'tiltee', text: reply, fallback }]);
    } finally {
      setBusy(false);
    }
  }, [busy]);

  // Widgets' "Ask TILT-ee to summarise" lands here.
  useEffect(() => {
    if (!visible) return undefined;
    return registerTiltee((req) => { setOpen(true); void send(req); });
  }, [visible, send]);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy, open]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { if (!visible) setOpen(false); }, [visible]);

  if (!visible) return null;

  const submit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    const blocked = paceCheck(text, last.current, pausedUntil.current);
    if (blocked) { setNotice(blocked); return; }
    setDraft('');
    void send({ prompt: text });
  };
  const close = () => { setOpen(false); button.current?.focus(); };

  return (
    <>
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label="Chat with TILT-ee"
          onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
          className="fixed z-[60] bottom-24 right-4 sm:right-6 w-[min(380px,calc(100vw-2rem))] h-[min(560px,calc(100vh-8rem))] flex flex-col rounded-2xl border bg-surface text-fg shadow-2xl animate-[fade-in_150ms_ease-out]"
        >
          <header className="flex items-center gap-2.5 px-4 py-3 border-b">
            <span className="h-8 w-8 rounded-full bg-accent/15 text-accent-fg flex items-center justify-center"><TiltBird size={20} /></span>
            <div className="flex-1 min-w-0">
              <h2 className="font-bold leading-tight">TILT-ee</h2>
              <p className="text-[11px] text-muted">AI assistant · can make mistakes · not financial advice</p>
            </div>
            <button type="button" onClick={close} aria-label="Close chat" className="p-1.5 rounded-md text-muted hover:text-fg hover:bg-surface-2"><X size={18} aria-hidden="true" /></button>
          </header>
          <div ref={list} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-sm" aria-live="polite" aria-relevant="additions">
            {msgs.map((m) => (m.from === 'user' ? (
              <div key={m.id} className="flex flex-col items-end gap-1">
                {m.image && <img src={m.image} alt={m.source ? `Picture of ${m.source}` : 'Widget picture'} className="max-w-[75%] rounded-lg border" />}
                <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-accent text-on-accent px-3 py-2 whitespace-pre-wrap break-words">
                  {m.text}{m.source && <span className="block text-[11px] opacity-80 mt-0.5">{m.source}</span>}
                </p>
              </div>
            ) : (
              <div key={m.id} className="flex items-end gap-2">
                <span className="h-7 w-7 shrink-0 rounded-full bg-accent/15 text-accent-fg flex items-center justify-center"><TiltBird size={18} /></span>
                <div className={`max-w-[85%] rounded-2xl rounded-bl-sm px-3 py-2 break-words ${m.fallback ? 'bg-surface-2 text-muted italic' : 'bg-surface-2'}`}><Rich text={m.text} /></div>
              </div>
            )))}
            {busy && <Typing />}
          </div>
          {notice && <p role="status" className="px-3 pt-2 text-xs text-danger">{notice}</p>}
          <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex items-end gap-2 border-t p-3">
            <label htmlFor={`${panelId}-input`} className="sr-only">Message TILT-ee</label>
            <textarea
              ref={input} id={`${panelId}-input`} rows={1} value={draft} maxLength={1000}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
              placeholder="Ask about prices, sentiment or strategies"
              className="flex-1 resize-none max-h-28 rounded-lg border bg-canvas px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button type="submit" disabled={busy || !draft.trim()} aria-label="Send"
              className="h-9 w-9 shrink-0 rounded-lg bg-accent text-on-accent flex items-center justify-center hover:brightness-110 disabled:opacity-40 disabled:hover:brightness-100">
              <Send size={16} aria-hidden="true" />
            </button>
          </form>
          <p className="px-3 pb-2 -mt-1 text-[10px] text-muted">TILT-ee doesn’t remember earlier messages; each one is answered on its own.</p>
        </section>
      )}
      <button
        ref={button}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? 'Close TILT-ee chat' : 'Chat with TILT-ee, the AI assistant'}
        className="fixed z-[60] bottom-5 right-4 sm:right-6 h-14 w-14 rounded-full bg-accent text-on-accent shadow-lg hover:scale-105 transition-transform flex items-center justify-center focus-visible:ring-4 focus-visible:ring-accent/40"
      >
        {open ? <X size={24} aria-hidden="true" /> : <TiltBird size={30} />}
      </button>
    </>
  );
}
