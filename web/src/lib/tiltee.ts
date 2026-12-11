/** Hand-off point between widgets and the TILT-ee chat (built in PR 8).
 * Widgets call askTiltee(); the chat panel registers a handler when it mounts. */
export interface TilteeRequest {
  /** Text sent as the user's message. */
  prompt: string;
  /** PNG of the widget as a data URL. */
  image?: string;
  /** The widget's data as compact JSON. */
  data?: unknown;
  /** Widget title, for the chat bubble. */
  source?: string;
}

type Handler = (req: TilteeRequest) => void;
let handler: Handler | null = null;

export function registerTiltee(h: Handler): () => void {
  handler = h;
  return () => { if (handler === h) handler = null; };
}

/** Returns false when no chat is listening (not built yet, or logged out). */
export function askTiltee(req: TilteeRequest): boolean {
  if (!handler) return false;
  handler(req);
  return true;
}
