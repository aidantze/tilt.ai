import { describe, expect, it } from 'vitest';
import { findFreeSpot, flow } from './layout';

describe('findFreeSpot', () => {
  it('uses the top-left corner of an empty grid', () => {
    expect(findFreeSpot([], 2, 2, 8)).toEqual({ x: 0, y: 0 });
  });
  it('fills a gap beside existing widgets', () => {
    expect(findFreeSpot([{ x: 0, y: 0, w: 4, h: 3 }], 4, 3, 8)).toEqual({ x: 4, y: 0 });
  });
  it('finds a hole lower down before going to the bottom', () => {
    const items = [{ x: 0, y: 0, w: 8, h: 2 }, { x: 0, y: 2, w: 4, h: 2 }, { x: 0, y: 4, w: 8, h: 2 }];
    expect(findFreeSpot(items, 4, 2, 8)).toEqual({ x: 4, y: 2 });
  });
  it('goes below everything when no hole fits', () => {
    expect(findFreeSpot([{ x: 0, y: 0, w: 8, h: 3 }], 3, 2, 8)).toEqual({ x: 0, y: 3 });
  });
  it('clamps wide widgets to narrow grids', () => {
    expect(findFreeSpot([], 6, 2, 2)).toEqual({ x: 0, y: 0 });
  });
});

describe('flow', () => {
  it('packs boxes left to right, then down', () => {
    expect(flow([{ w: 4, h: 2 }, { w: 4, h: 2 }, { w: 8, h: 1 }], 8)).toEqual([
      { x: 0, y: 0, w: 4, h: 2 }, { x: 4, y: 0, w: 4, h: 2 }, { x: 0, y: 2, w: 8, h: 1 },
    ]);
  });
});
