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
import { computeGrid } from './grid';
import type { Box } from './types';

function box(partial: Partial<Box> & Pick<Box, 'id' | 'col' | 'row' | 'w' | 'd' | 'h'>): Box {
  return { color: 0, ...partial };
}

const grid = computeGrid(440, 350); // 10 × 8
const noCuts = { columnCuts: [], rowCuts: [] };

describe('export plan', () => {
  it('downloads a single baseplate as a plain STL when there are no boxes and no cuts', () => {
    const plan = buildExportPlan([], grid, noCuts, true);
    expect(plan.single).toBe(true);
    expect(plan.archiveName).toBe('gridfinity.zip');
    expect(plan.files).toEqual([
      { kind: 'baseplate', name: 'baseplate_10x8.stl', cols: 10, rows: 8, clipHoles: true },
    ]);
  });

  it('zips the baseplate together with a single box named by dimensions', () => {
    const plan = buildExportPlan(
      [box({ id: 'a', col: 0, row: 0, w: 2, d: 3, h: 6 })],
      grid,
      noCuts,
      true,
    );
    expect(plan.single).toBe(false);
    expect(plan.archiveName).toBe('gridfinity.zip');
    expect(plan.files).toEqual([
      { kind: 'baseplate', name: 'baseplate_10x8.stl', cols: 10, rows: 8, clipHoles: true },
      { kind: 'box', name: 'box_2x3x6u.stl', dims: { w: 2, d: 3, h: 6 } },
    ]);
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
    const plan = buildExportPlan(boxes, grid, noCuts, true);
    expect(plan.single).toBe(false);
    expect(plan.files.map((f) => f.name)).toEqual([
      'baseplate_10x8.stl',
      'box_01_3x1x6u.stl',
      'box_02_2x2x3u.stl',
      'box_03_1x1x2u.stl',
      'box_04_1x1x2u.stl',
    ]);
  });

  it('names split baseplate pieces and adds one clip file with the total quantity', () => {
    const cuts = { columnCuts: [5], rowCuts: [4] };
    const plan = buildExportPlan([], grid, cuts, true);
    expect(plan.single).toBe(false);
    expect(plan.files.map((f) => (f.kind === 'baseplate' ? `${f.name}|${f.clipHoles}` : f.name))).toEqual([
      'baseplate_r1c1_5x4.stl|true',
      'baseplate_r1c2_5x4.stl|true',
      'baseplate_r2c1_5x4.stl|true',
      'baseplate_r2c2_5x4.stl|true',
      'clip_x18.stl',
    ]);
  });

  it('omits clips and socket holes when connectable is off', () => {
    const cuts = { columnCuts: [3], rowCuts: [] };
    const plan = buildExportPlan([], grid, cuts, false);
    expect(plan.files.map((f) => f.name)).toEqual([
      'baseplate_r1c1_3x8.stl',
      'baseplate_r1c2_7x8.stl',
    ]);
    expect(plan.files.every((f) => f.kind !== 'baseplate' || f.clipHoles === false)).toBe(true);
    expect(plan.files.some((f) => f.kind === 'clip')).toBe(false);
  });

  it('picks sensible names for uneven manual cuts and single-axis splits', () => {
    const plan = buildExportPlan([], grid, { columnCuts: [3, 5], rowCuts: [4] }, true);
    expect(plan.files.filter((f) => f.kind === 'baseplate').map((f) => f.name)).toEqual([
      'baseplate_r1c1_3x4.stl',
      'baseplate_r1c2_2x4.stl',
      'baseplate_r1c3_5x4.stl',
      'baseplate_r2c1_3x4.stl',
      'baseplate_r2c2_2x4.stl',
      'baseplate_r2c3_5x4.stl',
    ]);
    // 2 vertical cuts × 8 rows + 1 horizontal cut × 10 cols = 26 clips.
    const clip = plan.files.find((f) => f.kind === 'clip');
    expect(clip?.name).toBe('clip_x26.stl');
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
