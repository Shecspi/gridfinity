import { describe, expect, it } from 'vitest';
import { computeGrid } from './grid';
import {
  autoCutsForBed,
  balancedCuts,
  boxFitsBed,
  computePieces,
  countClips,
  dimsFitBed,
  normalizeCuts,
  pieceFitsBed,
  splitSegments,
} from './split';

const grid10x8 = computeGrid(440, 350); // 10 × 8
const bed220 = { width: 220, height: 220 };

describe('cut normalization and segments', () => {
  it('keeps sorted unique integer boundaries inside the grid', () => {
    expect(normalizeCuts([5, 0, 10, 5, 2.5, -1, 3], 10)).toEqual([3, 5]);
    expect(normalizeCuts([], 10)).toEqual([]);
    expect(normalizeCuts([1, 9], 10)).toEqual([1, 9]);
  });

  it('splits cell counts into contiguous segments', () => {
    expect(splitSegments(10, [])).toEqual([{ start: 0, end: 10, size: 10 }]);
    expect(splitSegments(10, [5])).toEqual([
      { start: 0, end: 5, size: 5 },
      { start: 5, end: 10, size: 5 },
    ]);
    expect(splitSegments(11, [4, 8])).toEqual([
      { start: 0, end: 4, size: 4 },
      { start: 4, end: 8, size: 4 },
      { start: 8, end: 11, size: 3 },
    ]);
  });
});

describe('pieces', () => {
  it('returns one whole piece without cuts', () => {
    const pieces = computePieces(grid10x8, [], []);
    expect(pieces).toEqual([
      {
        rowIndex: 1,
        colIndex: 1,
        col0: 0,
        row0: 0,
        cols: 10,
        rows: 8,
        widthMm: 420,
        heightMm: 336,
      },
    ]);
  });

  it('computes row-major pieces for cuts on both axes', () => {
    const pieces = computePieces(grid10x8, [5], [4]);
    expect(pieces.map((p) => `${p.rowIndex}c${p.colIndex}:${p.col0},${p.row0}:${p.cols}×${p.rows}`)).toEqual([
      '1c1:0,0:5×4',
      '1c2:5,0:5×4',
      '2c1:0,4:5×4',
      '2c2:5,4:5×4',
    ]);
    expect(pieces[0].widthMm).toBe(210);
    expect(pieces[0].heightMm).toBe(168);
  });

  it('handles uneven cuts along one axis', () => {
    const pieces = computePieces(grid10x8, [3, 5], []);
    expect(pieces.map((p) => `${p.col0}+${p.cols}`)).toEqual(['0+3', '3+2', '5+5']);
    expect(pieces.every((p) => p.rowIndex === 1 && p.rows === 8)).toBe(true);
  });
});

describe('clips', () => {
  it('counts one clip per cell along every cut', () => {
    expect(countClips(grid10x8, [], [], true)).toBe(0);
    expect(countClips(grid10x8, [5], [], true)).toBe(8); // 1 vertical cut × 8 rows
    expect(countClips(grid10x8, [], [4], true)).toBe(10); // 1 horizontal cut × 10 cols
    expect(countClips(grid10x8, [5], [4], true)).toBe(18);
    expect(countClips(grid10x8, [3, 5], [4], true)).toBe(2 * 8 + 1 * 10);
    expect(countClips(grid10x8, [5], [4], false)).toBe(0);
  });

  it('ignores invalid cuts when counting clips', () => {
    expect(countClips(grid10x8, [0, 10, 5], [4, 8], true)).toBe(18);
  });
});

describe('printer bed fit', () => {
  it('allows rotation by 90° for pieces', () => {
    expect(pieceFitsBed({ widthMm: 210, heightMm: 168 }, bed220)).toBe(true);
    expect(pieceFitsBed({ widthMm: 220, heightMm: 168 }, bed220)).toBe(true);
    // Fits only when rotated on a 150 × 250 bed.
    expect(pieceFitsBed({ widthMm: 210, heightMm: 140 }, { width: 150, height: 250 })).toBe(true);
    expect(pieceFitsBed({ widthMm: 210, heightMm: 168 }, { width: 150, height: 250 })).toBe(false);
    expect(dimsFitBed(252, 220, { width: 210, height: 300 })).toBe(false);
    expect(dimsFitBed(252, 126, { width: 300, height: 210 })).toBe(true);
  });

  it('checks box footprints with the 42n−0.5 gap', () => {
    expect(boxFitsBed({ w: 5, d: 5 }, bed220)).toBe(true);
    expect(boxFitsBed({ w: 6, d: 1 }, bed220)).toBe(false); // 251.5 mm wide
    expect(boxFitsBed({ w: 6, d: 1 }, { width: 260, height: 100 })).toBe(true);
    // 251.5 × 209.5 fits only when rotated on a 210 × 260 bed.
    expect(boxFitsBed({ w: 6, d: 5 }, { width: 210, height: 260 })).toBe(true);
    expect(boxFitsBed({ w: 6, d: 5 }, { width: 200, height: 200 })).toBe(false);
  });
});

describe('balanced cuts and auto-split', () => {
  it('produces the minimum number of near-equal chunks within the limit', () => {
    expect(balancedCuts(10, 5)).toEqual([5]);
    expect(balancedCuts(11, 5)).toEqual([4, 8]);
    expect(balancedCuts(8, 5)).toEqual([4]);
    expect(balancedCuts(5, 5)).toEqual([]);
    expect(balancedCuts(3, 5)).toEqual([]);
    expect(balancedCuts(7, 2)).toEqual([2, 4, 6]); // 2+2+2+1
    expect(balancedCuts(10, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const cap of [1, 2, 3, 4, 5, 6]) {
      for (const count of [1, 2, 5, 7, 11, 14]) {
        const cuts = balancedCuts(count, cap);
        const sizes = splitSegments(count, cuts).map((s) => s.size);
        expect(Math.max(...sizes)).toBeLessThanOrEqual(cap);
        expect(sizes.length).toBe(Math.ceil(count / cap));
      }
    }
  });

  it('auto-splits 10×8 for a 220×220 bed into 5+5 and 4+4', () => {
    expect(autoCutsForBed(grid10x8, bed220)).toEqual({ columnCuts: [5], rowCuts: [4] });
    const pieces = computePieces(grid10x8, [5], [4]);
    expect(pieces).toHaveLength(4);
    expect(pieces.every((p) => pieceFitsBed(p, bed220))).toBe(true);
    // every piece is at most 5×5 cells
    expect(pieces.every((p) => p.cols <= 5 && p.rows <= 5)).toBe(true);
  });

  it('auto-split returns no cuts when the whole grid fits the bed', () => {
    expect(autoCutsForBed(grid10x8, { width: 500, height: 500 })).toEqual({
      columnCuts: [],
      rowCuts: [],
    });
    expect(autoCutsForBed(grid10x8, { width: 100, height: 100 })).toEqual({
      columnCuts: [2, 4, 6, 8],
      rowCuts: [2, 4, 6],
    });
  });
});
