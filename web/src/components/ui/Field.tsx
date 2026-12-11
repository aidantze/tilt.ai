import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: ReactNode;
}

export const inputClass =
  'w-full px-3 py-2 rounded-md border bg-surface text-fg placeholder:text-muted/70 ' +
  'focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent aria-[invalid=true]:border-negative';

/** Labelled text input with optional hint and error, wired up for screen readers. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, error, hint, id, type = 'text', className = '', ...rest }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error ? `${inputId}-err` : null, hint ? `${inputId}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="block text-sm font-medium mb-1">{label}</label>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClass} ${isPassword ? 'pr-10' : ''}`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            className="absolute inset-y-0 right-0 px-3 text-muted hover:text-fg"
            aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          >
            {shown ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && !error && <p id={`${inputId}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${inputId}-err`} className="mt-1 text-xs text-negative">{error}</p>}
    </div>
  );
});

export function Checkbox({ label, checked, onChange, id, description }: {
  label: ReactNode; checked: boolean; onChange: (v: boolean) => void; id?: string; description?: string;
}) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <div className="flex items-start gap-2.5">
      <input
        id={cid}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-[rgb(var(--c-accent-fg))]"
        aria-describedby={description ? `${cid}-d` : undefined}
      />
      <div className="text-sm">
        <label htmlFor={cid}>{label}</label>
        {description && <p id={`${cid}-d`} className="text-xs text-muted">{description}</p>}
      </div>
    </div>
  );
}

export function PrimaryButton({ children, className = '', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`w-full bg-accent text-on-accent font-bold py-2.5 px-4 rounded-lg transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
