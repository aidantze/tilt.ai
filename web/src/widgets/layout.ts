/** Pure grid helpers (unit tested). Coordinates are in grid units. */
export interface Box { x: number; y: number; w: number; h: number }

export const BREAKPOINTS = { lg: 1100, md: 820, sm: 560, xs: 0 } as const;
export const COLS = { lg: 8, md: 6, sm: 4, xs: 2 } as const;
export type Breakpoint = keyof typeof COLS;
export const ROW_HEIGHT = 60;

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** First free spot for a w×h box, scanning rows top to bottom, left to right. */
export function findFreeSpot(items: Box[], w: number, h: number, cols: number): { x: number; y: number } {
  const width = Math.min(w, cols);
  const bottom = items.reduce((m, it) => Math.max(m, it.y + it.h), 0);
  for (let y = 0; y <= bottom; y++) {
    for (let x = 0; x + width <= cols; x++) {
      const box = { x, y, w: width, h };
      if (!items.some((it) => overlaps(it, box))) return { x, y };
    }
  }
  return { x: 0, y: bottom };
}

/** Flow boxes left to right into `cols` columns (used to build the default layout). */
export function flow(sizes: { w: number; h: number }[], cols: number): Box[] {
  const placed: Box[] = [];
  for (const s of sizes) {
    const w = Math.min(s.w, cols);
    const { x, y } = findFreeSpot(placed, w, s.h, cols);
    placed.push({ x, y, w, h: s.h });
  }
  return placed;
}
