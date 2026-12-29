import { computePieces, countClips } from './split';
import type { Box, GridInfo } from './types';

export const ZIP_FILE_NAME = 'gridfinity.zip';

export interface ExportDims {
  w: number;
  d: number;
  h: number;
}

export type ExportFile =
  | { kind: 'box'; name: string; dims: ExportDims }
  | { kind: 'baseplate'; name: string; cols: number; rows: number; clipHoles: boolean }
  | { kind: 'clip'; name: string };

export interface ExportCuts {
  columnCuts: readonly number[];
  rowCuts: readonly number[];
}

export interface ExportPlan {
  single: boolean;
  files: ExportFile[];
  archiveName: string;
}

/** Row-major: top to bottom, left to right within a row. */
export function sortBoxesForExport<T extends Pick<Box, 'row' | 'col' | 'w' | 'd' | 'h'>>(boxes: readonly T[]): T[] {
  return [...boxes].sort(
    (a, b) => a.row - b.row || a.col - b.col || a.w - b.w || a.d - b.d || a.h - b.h,
  );
}

export function singleFileName(dims: ExportDims): string {
  return `box_${dims.w}x${dims.d}x${dims.h}u.stl`;
}

export function multiFileName(index1Based: number, dims: ExportDims): string {
  return `box_${String(index1Based).padStart(2, '0')}_${dims.w}x${dims.d}x${dims.h}u.stl`;
}

export function singleBaseplateFileName(cols: number, rows: number): string {
  return `baseplate_${cols}x${rows}.stl`;
}

export function multiBaseplateFileName(
  rowIndex: number,
  colIndex: number,
  cols: number,
  rows: number,
): string {
  return `baseplate_r${rowIndex}c${colIndex}_${cols}x${rows}.stl`;
}

export function clipFileName(count: number): string {
  return `clip_x${count}.stl`;
}

/**
 * Files that go into the download: baseplate pieces (row-major), then the clip
 * (when there are seams), then boxes (row-major). A single file is downloaded
 * as a plain STL; two or more files are packed into a ZIP.
 */
export function buildExportPlan(
  boxes: readonly Box[],
  grid: GridInfo,
  cuts: ExportCuts,
  connectable: boolean,
): ExportPlan {
  const files: ExportFile[] = [];
  const pieces = computePieces(grid, cuts.columnCuts, cuts.rowCuts);

  for (const piece of pieces) {
    const name =
      pieces.length === 1
        ? singleBaseplateFileName(piece.cols, piece.rows)
        : multiBaseplateFileName(piece.rowIndex, piece.colIndex, piece.cols, piece.rows);
    files.push({
      kind: 'baseplate',
      name,
      cols: piece.cols,
      rows: piece.rows,
      clipHoles: connectable,
    });
  }

  const clips = countClips(grid, cuts.columnCuts, cuts.rowCuts, connectable);
  if (clips > 0) files.push({ kind: 'clip', name: clipFileName(clips) });

  const sorted = sortBoxesForExport(boxes);
  sorted.forEach((box, index) => {
    const dims = { w: box.w, d: box.d, h: box.h };
    files.push({
      kind: 'box',
      name: sorted.length === 1 ? singleFileName(dims) : multiFileName(index + 1, dims),
      dims,
    });
  });

  return { single: files.length === 1, files, archiveName: ZIP_FILE_NAME };
}
