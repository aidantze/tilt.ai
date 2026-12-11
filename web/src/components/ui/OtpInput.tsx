import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { clearDigit, fillDigits } from '../../lib/otp';

interface Props {
  value: string[];
  onChange: (digits: string[]) => void;
  label: string;
  invalid?: boolean;
  describedBy?: string;
}

/** Six boxes that behave like one field: typing advances, Backspace goes back, paste fills all. */
export default function OtpInput({ value, onChange, label, invalid, describedBy }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => { const el = refs.current[i]; el?.focus(); el?.select(); };

  const write = (i: number, text: string) => {
    const r = fillDigits(value, i, text);
    onChange(r.digits);
    focus(r.focus);
  };
  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const r = clearDigit(value, i);
      onChange(r.digits);
      focus(r.focus);
    } else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); focus(i - 1); }
    else if (e.key === 'ArrowRight' && i < value.length - 1) { e.preventDefault(); focus(i + 1); }
    else if (e.key === 'Home') { e.preventDefault(); focus(0); }
    else if (e.key === 'End') { e.preventDefault(); focus(value.length - 1); }
  };
  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    write(i, e.clipboardData.getData('text'));
  };

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="flex justify-center gap-2 sm:gap-3">
      {value.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={value.length}
          aria-label={`Digit ${i + 1} of ${value.length}`}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            // Autofill can put the whole code in one box; otherwise keep the newest digit.
            const v = e.target.value;
            write(i, v.length >= value.length ? v : v.slice(-1));
          }}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={(e) => onPaste(i, e)}
          className={`w-11 h-14 sm:w-12 sm:h-14 text-center text-2xl font-semibold rounded-lg border-2 bg-surface text-fg
            focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/40
            ${invalid ? 'border-negative' : 'border-line'}`}
        />
      ))}
    </div>
  );
}
