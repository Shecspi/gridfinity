import { describe, expect, it } from 'vitest';
import {
  addBox,
  duplicateBox,
  emptyLayout,
  gridOf,
  setAlignment,
  setConnectable,
  setCuts,
  setPlaceDim,
  setPrinterBedDim,
  toggleColumnCut,
  toggleRowCut,
  updateBox,
} from './projectContent';
import { layoutOf } from './projectContent';
import { createProject } from './storage';
import type { Box, LayoutSnapshot } from './types';

function layoutWithBoxes(boxes: Box[]): LayoutSnapshot {
  return { ...emptyLayout(), placeMm: { width: 420, depth: 420 }, boxes };
}

function box(partial: Partial<Box> & Pick<Box, 'id' | 'col' | 'row'>): Box {
  return { w: 1, d: 1, h: 3, color: 0, ...partial };
}

describe('layout creation and alignment', () => {
  it('builds a default layout and extracts it from a project', () => {
    const project = createProject('Тест');
    expect(layoutOf(project)).toEqual({
      placeMm: { width: 440, depth: 350 },
      alignment: { h: 'center', v: 'center' },
      boxes: [],
      printerBedMm: { width: 220, height: 220 },
      columnCuts: [],
      rowCuts: [],
      connectable: true,
    });
    expect(gridOf(emptyLayout())).toMatchObject({ cols: 10, rows: 8 });
  });

  it('keeps the same reference for a no-op alignment and returns a new one otherwise', () => {
    const layout = emptyLayout();
    expect(setAlignment(layout, { h: 'center', v: 'center' })).toBe(layout);
    const next = setAlignment(layout, { h: 'left', v: 'top' });
    expect(next).not.toBe(layout);
    expect(next.alignment).toEqual({ h: 'left', v: 'top' });
    expect(layout.alignment).toEqual({ h: 'center', v: 'center' });
  });
});

describe('adding boxes', () => {
  it('adds a valid box with default height and rejects collisions and bad rects', () => {
    const layout = emptyLayout();
    const result = addBox(layout, { col: 1, row: 2, w: 2, d: 3 }, 'box-1', 4);
    expect(result).not.toBeNull();
    expect(result!.box).toEqual({ id: 'box-1', col: 1, row: 2, w: 2, d: 3, h: 3, color: 4 });
    const next = result!.layout;
    expect(addBox(next, { col: 2, row: 3, w: 1, d: 1 }, 'box-2', 0)).toBeNull();
    expect(addBox(next, { col: 9, row: 0, w: 2, d: 1 }, 'box-2', 0)).toBeNull();
    // boundary: exact fit at the far corner
    expect(addBox(next, { col: 8, row: 0, w: 2, d: 1 }, 'box-3', 1)).not.toBeNull();
  });
});

describe('updating boxes', () => {
  const origin = box({ id: 'a', col: 1, row: 1, w: 2, d: 2, h: 4 });
  const other = box({ id: 'b', col: 5, row: 1, w: 2, d: 2 });
  const layout = layoutWithBoxes([origin, other]);

  it('moves, resizes and changes height', () => {
    const moved = updateBox(layout, 'a', { col: 2, row: 2 });
    expect(moved.changed).toBe(true);
    expect(moved.layout.boxes[0]).toMatchObject({ col: 2, row: 2, w: 2, d: 2, h: 4 });

    const resized = updateBox(layout, 'a', { w: 3, d: 4 });
    expect(resized.changed).toBe(true);
    expect(resized.layout.boxes[0]).toMatchObject({ w: 3, d: 4 });

    const taller = updateBox(layout, 'a', { h: 20 });
    expect(taller.changed).toBe(true);
    expect(taller.layout.boxes[0].h).toBe(20);
  });

  it('rejects invalid updates without changing the layout', () => {
    expect(updateBox(layout, 'a', { col: 4 }).changed).toBe(false); // collision with b
    expect(updateBox(layout, 'a', { col: 9 }).changed).toBe(false); // out of grid
    expect(updateBox(layout, 'a', { h: 1 }).changed).toBe(false);
    expect(updateBox(layout, 'a', { h: 21 }).changed).toBe(false);
    expect(updateBox(layout, 'a', { h: 3.5 }).changed).toBe(false);
    expect(updateBox(layout, 'a', { w: 0 }).changed).toBe(false);
    expect(updateBox(layout, 'missing', { col: 0 }).changed).toBe(false);
    const noop = updateBox(layout, 'a', { col: 1, h: 4 });
    expect(noop.changed).toBe(false);
    expect(noop.layout).toBe(layout);
  });
});

describe('shrinking the place', () => {
  it('removes boxes that no longer fit and reports them', () => {
    const inside = box({ id: 'in', col: 0, row: 0, w: 2, d: 2 });
    const outside = box({ id: 'out', col: 8, row: 0, w: 2, d: 2 });
    const layout = layoutWithBoxes([inside, outside]); // 10 × 10
    const result = setPlaceDim(layout, 'width', 336); // 8 cells wide
    expect(result).not.toBeNull();
    expect(result!.layout.placeMm).toEqual({ width: 336, depth: 420 });
    expect(result!.layout.boxes.map((b) => b.id)).toEqual(['in']);
    expect(result!.removed.map((b) => b.id)).toEqual(['out']);
  });

  it('keeps untouched boxes inside and rejects invalid dimensions', () => {
    const layout = layoutWithBoxes([box({ id: 'in', col: 0, row: 0 })]);
    const result = setPlaceDim(layout, 'depth', 210);
    expect(result).not.toBeNull();
    expect(result!.layout.boxes).toHaveLength(1);
    expect(result!.removed).toHaveLength(0);
    expect(setPlaceDim(layout, 'width', 41)).toBeNull();
    expect(setPlaceDim(layout, 'width', 1261)).toBeNull();
    expect(setPlaceDim(layout, 'width', 420)!.layout).toBe(layout);
  });

  it('drops cut lines that fall outside the shrunken grid', () => {
    const layout: LayoutSnapshot = {
      ...layoutWithBoxes([]),
      columnCuts: [2, 5, 8],
      rowCuts: [3, 6],
    };
    const result = setPlaceDim(layout, 'width', 210); // 5 × 10 cells
    expect(result).not.toBeNull();
    expect(result!.layout.columnCuts).toEqual([2]);
    const result2 = setPlaceDim(layout, 'depth', 210); // 10 × 5 cells
    expect(result2!.layout.rowCuts).toEqual([3]);
  });
});

describe('baseplate splits and printer bed', () => {
  it('toggles column cuts only on internal boundaries and keeps them sorted', () => {
    const layout = emptyLayout(); // 10 × 8
    expect(toggleColumnCut(layout, 0)).toBe(layout);
    expect(toggleColumnCut(layout, 10)).toBe(layout);
    expect(toggleColumnCut(layout, 1.5)).toBe(layout);
    const a = toggleColumnCut(layout, 5);
    expect(a.columnCuts).toEqual([5]);
    const b = toggleColumnCut(a, 2);
    expect(b.columnCuts).toEqual([2, 5]);
    const c = toggleColumnCut(b, 5);
    expect(c.columnCuts).toEqual([2]);
    expect(toggleRowCut(layout, 8)).toBe(layout);
    expect(toggleRowCut(layout, 3).rowCuts).toEqual([3]);
  });

  it('updates the printer bed with validation and the same-reference no-op', () => {
    const layout = emptyLayout();
    expect(setPrinterBedDim(layout, 'width', 220)).toBe(layout);
    const bigger = setPrinterBedDim(layout, 'width', 300);
    expect(bigger.printerBedMm).toEqual({ width: 300, height: 220 });
    expect(setPrinterBedDim(layout, 'height', 41)).toBe(layout);
    expect(setPrinterBedDim(layout, 'height', 2001)).toBe(layout);
    expect(setPrinterBedDim(layout, 'width', Number.NaN)).toBe(layout);
  });

  it('toggles connectable and replaces cuts atomically', () => {
    const layout = emptyLayout();
    expect(setConnectable(layout, true)).toBe(layout);
    expect(setConnectable(layout, false).connectable).toBe(false);
    const cut = setCuts(layout, { columnCuts: [5], rowCuts: [4] });
    expect(cut.columnCuts).toEqual([5]);
    expect(cut.rowCuts).toEqual([4]);
    expect(setCuts(cut, { columnCuts: [5], rowCuts: [4] })).toBe(cut);
    // out-of-range and duplicate cuts are normalized
    const norm = setCuts(layout, { columnCuts: [10, 0, 3, 3, -1], rowCuts: [8, 2] });
    expect(norm.columnCuts).toEqual([3]);
    expect(norm.rowCuts).toEqual([2]);
  });
});

describe('duplicating', () => {
  it('finds the first free spot and copies parameters', () => {
    const layout = layoutWithBoxes([box({ id: 'a', col: 0, row: 0, w: 2, d: 2, h: 6, color: 3 })]);
    const result = duplicateBox(layout, 'a', 'copy');
    expect(result.box).toEqual({ id: 'copy', col: 2, row: 0, w: 2, d: 2, h: 6, color: 3 });
  });

  it('returns null when no space is left', () => {
    const full = layoutWithBoxes([box({ id: 'big', col: 0, row: 0, w: 10, d: 10 })]);
    expect(duplicateBox(full, 'big', 'copy').box).toBeNull();
    expect(duplicateBox(full, 'missing', 'copy').box).toBeNull();
  });
});
