import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

type Notify = (message: string) => void;
const ToastContext = createContext<Notify>(() => {});

/** Small bottom-centre message, announced to screen readers. One at a time. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number>();
  const notify = useCallback<Notify>((m) => {
    setMessage(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3500);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div aria-live="polite" className="fixed bottom-6 inset-x-0 z-[60] flex justify-center pointer-events-none px-4">
        {message && (
          <div className="pointer-events-auto flex items-center gap-2 bg-fg text-surface text-sm px-4 py-2.5 rounded-lg shadow-lg animate-[fade-in_150ms_ease-out]">
            <Info size={16} aria-hidden="true" /> {message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** For controls that look real but do nothing in the prototype. */
export function usePlaceholder() {
  const notify = useToast();
  return useCallback((what = 'This') => notify(`${what} is a placeholder in this prototype.`), [notify]);
}
