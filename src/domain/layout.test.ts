import { describe, expect, it } from 'vitest';
import {
  canPlaceRect,
  countUsedCells,
  findFreeSpot,
  isRectInGrid,
  maxDepthFor,
  maxWidthFor,
  nextFreeColor,
  rectsOverlap,
  shrinkBoxesToGrid,
} from './layout';
import { computeGrid } from './grid';
import type { Box } from './types';

function makeBox(partial: Partial<Box> & Pick<Box, 'col' | 'row'>): Box {
  return { id: `b-${partial.col}-${partial.row}-${partial.w ?? 1}`, w: 1, d: 1, h: 3, color: 0, ...partial };
}

const grid = computeGrid(462, 336); // 11 × 8 cells

describe('rectangle rules', () => {
  it('checks grid bounds and overlaps', () => {
    expect(isRectInGrid({ col: 0, row: 0, w: 1, d: 1 }, grid)).toBe(true);
    expect(isRectInGrid({ col: 10, row: 7, w: 1, d: 1 }, grid)).toBe(true);
    expect(isRectInGrid({ col: 11, row: 0, w: 1, d: 1 }, grid)).toBe(false);
    expect(isRectInGrid({ col: -1, row: 0, w: 1, d: 1 }, grid)).toBe(false);
    expect(isRectInGrid({ col: 0, row: 0, w: 12, d: 1 }, grid)).toBe(false);
    expect(rectsOverlap({ col: 0, row: 0, w: 2, d: 2 }, { col: 1, row: 1, w: 1, d: 1 })).toBe(true);
    expect(rectsOverlap({ col: 0, row: 0, w: 2, d: 2 }, { col: 2, row: 0, w: 1, d: 2 })).toBe(false);
  });

  it('validates placement against other boxes', () => {
    const boxes = [makeBox({ col: 0, row: 0, w: 2, d: 2 })];
    expect(canPlaceRect({ col: 2, row: 0, w: 2, d: 2 }, grid, boxes)).toBe(true);
    expect(canPlaceRect({ col: 1, row: 1, w: 2, d: 1 }, grid, boxes)).toBe(false);
    expect(canPlaceRect({ col: 0, row: 0, w: 2, d: 2 }, grid, boxes, boxes[0].id)).toBe(true);
  });
});

describe('growth limits', () => {
  it('finds how far a box can grow without colliding', () => {
    const box = makeBox({ col: 0, row: 0, w: 1, d: 1 });
    const boxes = [box, makeBox({ col: 4, row: 0, w: 1, d: 1 }), makeBox({ col: 0, row: 3, w: 1, d: 1 })];
    expect(maxWidthFor(box, grid, boxes)).toBe(4);
    expect(maxDepthFor(box, grid, boxes)).toBe(3);
  });

  it('stops at grid bounds', () => {
    const box = makeBox({ col: 8, row: 6, w: 1, d: 1 });
    expect(maxWidthFor(box, grid, [box])).toBe(3);
    expect(maxDepthFor(box, grid, [box])).toBe(2);
  });
});

describe('shrinking', () => {
  it('removes only boxes that no longer fit', () => {
    const inside = makeBox({ col: 0, row: 0, w: 2, d: 2 });
    const clipped = makeBox({ col: 7, row: 0, w: 4, d: 1 });
    const outside = makeBox({ col: 10, row: 5, w: 1, d: 1 });
    const smaller = computeGrid(336, 336); // 8 × 8
    const result = shrinkBoxesToGrid([inside, clipped, outside], smaller);
    expect(result.boxes.map((b) => b.id)).toEqual([inside.id]);
    expect(result.removed.map((b) => b.id)).toEqual([clipped.id, outside.id]);
  });
});

describe('free spots and colors', () => {
  it('finds the first free spot in row-major order', () => {
    const small = computeGrid(42 * 4, 42 * 2); // 4 × 2
    const boxes = [
      makeBox({ col: 0, row: 0, w: 2, d: 1 }),
      makeBox({ col: 0, row: 1, w: 4, d: 1 }),
    ];
    expect(findFreeSpot(small, boxes, 1, 1)).toEqual({ col: 2, row: 0 });
    expect(findFreeSpot(small, boxes, 3, 1)).toBeNull();
    expect(findFreeSpot(small, [], 4, 2)).toEqual({ col: 0, row: 0 });
    expect(findFreeSpot(small, [], 5, 1)).toBeNull();
  });

  it('counts used cells and picks the least used palette color', () => {
    const boxes = [
      makeBox({ col: 0, row: 0, w: 2, d: 3, color: 0 }),
      makeBox({ col: 2, row: 0, w: 1, d: 1, color: 0 }),
      makeBox({ col: 3, row: 0, w: 1, d: 1, color: 1 }),
    ];
    expect(countUsedCells(boxes)).toBe(8);
    expect(nextFreeColor([])).toBe(0);
    expect(nextFreeColor(boxes)).toBe(2);
  });
});
