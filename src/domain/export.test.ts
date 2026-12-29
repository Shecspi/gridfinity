import { describe, expect, it } from 'vitest';
import { buildExportPlan, singleFileName, sortBoxesForExport } from './export';
import {
  boxesCountLabel,
  fmtMm,
  fmtNum,
  formatInputNumber,
  freeCellsLabel,
  pluralRu,
} from './format';
import type { Box } from './types';

function box(partial: Partial<Box> & Pick<Box, 'id' | 'col' | 'row' | 'w' | 'd' | 'h'>): Box {
  return { color: 0, ...partial };
}

describe('export plan', () => {
  it('uses the single-file name for one box', () => {
    const plan = buildExportPlan([box({ id: 'a', col: 0, row: 0, w: 2, d: 3, h: 6 })]);
    expect(plan.single).toBe(true);
    expect(plan.archiveName).toBe('gridfinity-boxes.zip');
    expect(plan.files).toEqual([{ name: 'box_2x3x6u.stl', dims: { w: 2, d: 3, h: 6 } }]);
    expect(singleFileName({ w: 1, d: 1, h: 2 })).toBe('box_1x1x2u.stl');
  });

  it('orders multiple boxes row-major and numbers the files', () => {
    const boxes = [
      box({ id: 'bottom-left', col: 0, row: 4, w: 1, d: 1, h: 2 }),
      box({ id: 'top-right', col: 5, row: 0, w: 2, d: 2, h: 3 }),
      box({ id: 'top-left', col: 0, row: 0, w: 3, d: 1, h: 6 }),
      box({ id: 'bottom-right', col: 4, row: 4, w: 1, d: 1, h: 2 }),
    ];
    expect(sortBoxesForExport(boxes).map((b) => b.id)).toEqual([
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
    ]);
    const plan = buildExportPlan(boxes);
    expect(plan.single).toBe(false);
    expect(plan.files.map((f) => f.name)).toEqual([
      'box_01_3x1x6u.stl',
      'box_02_2x2x3u.stl',
      'box_03_1x1x2u.stl',
      'box_04_1x1x2u.stl',
    ]);
  });

  it('returns an empty plan for no boxes', () => {
    expect(buildExportPlan([])).toEqual({
      single: false,
      files: [],
      archiveName: 'gridfinity-boxes.zip',
    });
  });
});

describe('formatting', () => {
  it('formats numbers and millimetres with Russian decimal comma', () => {
    expect(fmtNum(125.5)).toBe('125,5');
    expect(fmtNum(42)).toBe('42');
    expect(fmtMm(460)).toBe('460 мм');
    expect(formatInputNumber(460.5)).toBe('460,5');
    expect(formatInputNumber(460)).toBe('460');
  });

  it('pluralizes Russian nouns', () => {
    expect(pluralRu(1, ['бокс', 'бокса', 'боксов'])).toBe('бокс');
    expect(pluralRu(2, ['бокс', 'бокса', 'боксов'])).toBe('бокса');
    expect(pluralRu(5, ['бокс', 'бокса', 'боксов'])).toBe('боксов');
    expect(pluralRu(11, ['бокс', 'бокса', 'боксов'])).toBe('боксов');
    expect(pluralRu(21, ['бокс', 'бокса', 'боксов'])).toBe('бокс');
    expect(boxesCountLabel(3)).toBe('3 бокса');
    expect(freeCellsLabel(8)).toBe('8 клеток');
  });
});
