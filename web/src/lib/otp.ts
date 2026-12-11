/** Pure logic for the six-box verification code input (unit tested). */
export const OTP_LENGTH = 6;

/** Put `text`'s digits into `digits` starting at `index`. Returns the new digits and the box
 * to focus next (the one after the last digit written, capped at the last box). */
export function fillDigits(digits: string[], index: number, text: string): { digits: string[]; focus: number } {
  const incoming = text.replace(/\D/g, '').split('');
  if (!incoming.length) return { digits, focus: index };
  // A full-length paste always fills from the first box.
  const start = incoming.length >= digits.length ? 0 : index;
  const next = [...digits];
  let i = start;
  for (const d of incoming) {
    if (i >= next.length) break;
    next[i++] = d;
  }
  return { digits: next, focus: Math.min(i, next.length - 1) };
}

/** Backspace: clear this box, or the previous one if this is already empty. */
export function clearDigit(digits: string[], index: number): { digits: string[]; focus: number } {
  const next = [...digits];
  if (next[index]) { next[index] = ''; return { digits: next, focus: index }; }
  const prev = Math.max(0, index - 1);
  next[prev] = '';
  return { digits: next, focus: prev };
}
