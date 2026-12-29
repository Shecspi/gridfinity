import { describe, expect, it } from 'vitest';
import {
  alignmentAriaLabel,
  alignmentTitle,
  computeGrid,
  computeInsetsMm,
  isValidBedDim,
  isValidPlaceDim,
  parseBedInput,
  parsePlaceInput,
} from './grid';

describe('computeGrid', () => {
  it('computes grid, leftover and sizes for 440×350', () => {
    expect(computeGrid(440, 350)).toEqual({
      cols: 10,
      rows: 8,
      gridWidthMm: 420,
      gridDepthMm: 336,
      leftoverWidthMm: 20,
      leftoverDepthMm: 14,
    });
  });

  it('handles the minimum and maximum sizes', () => {
    expect(computeGrid(42, 42)).toMatchObject({ cols: 1, rows: 1, leftoverWidthMm: 0, leftoverDepthMm: 0 });
    expect(computeGrid(1260, 1260)).toMatchObject({ cols: 30, rows: 30, leftoverWidthMm: 0, leftoverDepthMm: 0 });
    expect(computeGrid(461.9, 125.9)).toMatchObject({ cols: 10, rows: 2, leftoverWidthMm: 41.9, leftoverDepthMm: 41.9 });
  });

  it('does not lose an exact boundary cell to floating point noise', () => {
    expect(computeGrid(462, 504).cols).toBe(11);
    expect(computeGrid(462, 504).rows).toBe(12);
  });
});

describe('isValidPlaceDim', () => {
  it('accepts 42…1260 mm and rejects everything else', () => {
    expect(isValidPlaceDim(42)).toBe(true);
    expect(isValidPlaceDim(1260)).toBe(true);
    expect(isValidPlaceDim(41.9)).toBe(false);
    expect(isValidPlaceDim(1260.1)).toBe(false);
    expect(isValidPlaceDim(Number.NaN)).toBe(false);
    expect(isValidPlaceDim(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('parsePlaceInput', () => {
  it('parses integers and decimals with dot or comma', () => {
    expect(parsePlaceInput('440')).toEqual({ ok: true, value: 440 });
    expect(parsePlaceInput('460,5')).toEqual({ ok: true, value: 460.5 });
    expect(parsePlaceInput(' 460.5 ')).toEqual({ ok: true, value: 460.5 });
    expect(parsePlaceInput('42')).toEqual({ ok: true, value: 42 });
    expect(parsePlaceInput('1260')).toEqual({ ok: true, value: 1260 });
  });

  it('rejects empty, non-numeric and out-of-range values with a message', () => {
    const empty = parsePlaceInput('   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toContain('Укажите');
    const text = parsePlaceInput('abc');
    expect(text.ok).toBe(false);
    if (!text.ok) expect(text.error).toContain('число');
    const low = parsePlaceInput('41');
    expect(low.ok).toBe(false);
    if (!low.ok) expect(low.error).toContain('42');
    const high = parsePlaceInput('1261');
    expect(high.ok).toBe(false);
    if (!high.ok) expect(high.error).toContain('1260');
  });
});

describe('printer bed input', () => {
  it('accepts 42…2000 mm and parses decimals with comma or dot', () => {
    expect(isValidBedDim(42)).toBe(true);
    expect(isValidBedDim(2000)).toBe(true);
    expect(isValidBedDim(41.9)).toBe(false);
    expect(isValidBedDim(2000.1)).toBe(false);
    expect(parseBedInput('220')).toEqual({ ok: true, value: 220 });
    expect(parseBedInput('256,5')).toEqual({ ok: true, value: 256.5 });
    expect(parseBedInput('256.5')).toEqual({ ok: true, value: 256.5 });
  });

  it('reports range and format errors', () => {
    const low = parseBedInput('41');
    expect(low.ok).toBe(false);
    if (!low.ok) expect(low.error).toContain('42');
    const high = parseBedInput('2001');
    expect(high.ok).toBe(false);
    if (!high.ok) expect(high.error).toContain('2000');
    expect(parseBedInput('abc').ok).toBe(false);
    expect(parseBedInput('').ok).toBe(false);
  });
});

describe('alignment', () => {
  const grid = computeGrid(460, 370); // leftovers 40 × 34

  it('splits leftovers for center alignment', () => {
    expect(computeInsetsMm(grid, { h: 'center', v: 'center' })).toEqual({
      left: 20,
      right: 20,
      top: 17,
      bottom: 17,
    });
  });

  it('pushes leftovers to the opposite sides for edge and corner alignments', () => {
    expect(computeInsetsMm(grid, { h: 'left', v: 'top' })).toEqual({ left: 0, right: 40, top: 0, bottom: 34 });
    expect(computeInsetsMm(grid, { h: 'right', v: 'bottom' })).toEqual({ left: 40, right: 0, top: 34, bottom: 0 });
    expect(computeInsetsMm(grid, { h: 'left', v: 'center' })).toEqual({ left: 0, right: 40, top: 17, bottom: 17 });
  });

  it('formats Russian alignment titles and aria labels', () => {
    expect(alignmentTitle('center', 'center')).toBe('по центру');
    expect(alignmentTitle('left', 'top')).toBe('слева сверху');
    expect(alignmentTitle('right', 'bottom')).toBe('справа снизу');
    expect(alignmentTitle('center', 'top')).toBe('сверху по центру');
    expect(alignmentTitle('left', 'center')).toBe('слева посередине');
    expect(alignmentAriaLabel('left', 'top')).toBe('Слева сверху');
    expect(alignmentAriaLabel('center', 'center')).toBe('По центру посередине');
  });
});
