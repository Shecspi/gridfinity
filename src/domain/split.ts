import { FOOTPRINT_GAP_MM, GRID_MM } from './constants';
import type { BedMm, GridInfo } from './types';

export interface CutSegment {
  start: number;
  end: number;
  size: number;
}

export interface PieceInfo {
  /** 1-based row index of the piece in the cut grid (top to bottom). */
  rowIndex: number;
  /** 1-based column index of the piece in the cut grid (left to right). */
  colIndex: number;
  /** Top-left cell of the piece (0-based). */
  col0: number;
  row0: number;
  cols: number;
  rows: number;
  widthMm: number;
  heightMm: number;
}

/** Keep only ascending integer cut boundaries strictly inside (0, count). */
export function normalizeCuts(cuts: readonly number[], count: number): number[] {
  const unique = new Set<number>();
  for (const cut of cuts) {
    if (Number.isInteger(cut) && cut >= 1 && cut <= count - 1) unique.add(cut);
  }
  return [...unique].sort((a, b) => a - b);
}

/** Split `count` cells into segments by cut boundaries (boundary k is between cells k-1 and k). */
export function splitSegments(count: number, cuts: readonly number[]): CutSegment[] {
  const valid = normalizeCuts(cuts, count);
  const segments: CutSegment[] = [];
  let start = 0;
  for (const cut of [...valid, count]) {
    if (cut > start) {
      segments.push({ start, end: cut, size: cut - start });
      start = cut;
    }
  }
  return segments;
}

/** Rectangular pieces of the baseplate for the given column/row cuts, row-major order. */
export function computePieces(
  grid: GridInfo,
  columnCuts: readonly number[],
  rowCuts: readonly number[],
): PieceInfo[] {
  const colSegments = splitSegments(grid.cols, columnCuts);
  const rowSegments = splitSegments(grid.rows, rowCuts);
  const pieces: PieceInfo[] = [];
  rowSegments.forEach((rowSeg, rowIndex0) => {
    colSegments.forEach((colSeg, colIndex0) => {
      pieces.push({
        rowIndex: rowIndex0 + 1,
        colIndex: colIndex0 + 1,
        col0: colSeg.start,
        row0: rowSeg.start,
        cols: colSeg.size,
        rows: rowSeg.size,
        widthMm: colSeg.size * GRID_MM,
        heightMm: rowSeg.size * GRID_MM,
      });
    });
  });
  return pieces;
}

export function countCuts(columnCuts: readonly number[], rowCuts: readonly number[], grid: GridInfo): { columns: number; rows: number } {
  return {
    columns: normalizeCuts(columnCuts, grid.cols).length,
    rows: normalizeCuts(rowCuts, grid.rows).length,
  };
}

/**
 * One clip per cell along every cut: each vertical cut spans all rows, each
 * horizontal cut spans all columns.
 */
export function countClips(
  grid: GridInfo,
  columnCuts: readonly number[],
  rowCuts: readonly number[],
  connectable: boolean,
): number {
  if (!connectable) return 0;
  const cuts = countCuts(columnCuts, rowCuts, grid);
  return cuts.columns * grid.rows + cuts.rows * grid.cols;
}

/** A printed part fits the bed if it fits in either orientation (rotation by 90°). */
export function dimsFitBed(widthMm: number, depthMm: number, bed: BedMm): boolean {
  const eps = 1e-6;
  return (
    (widthMm <= bed.width + eps && depthMm <= bed.height + eps) ||
    (widthMm <= bed.height + eps && depthMm <= bed.width + eps)
  );
}

export function pieceFitsBed(piece: Pick<PieceInfo, 'widthMm' | 'heightMm'>, bed: BedMm): boolean {
  return dimsFitBed(piece.widthMm, piece.heightMm, bed);
}

export function boxFitsBed(box: { w: number; d: number }, bed: BedMm): boolean {
  const widthMm = box.w * GRID_MM - FOOTPRINT_GAP_MM;
  const depthMm = box.d * GRID_MM - FOOTPRINT_GAP_MM;
  return dimsFitBed(widthMm, depthMm, bed);
}

/**
 * Cut boundaries that divide `count` cells into the minimum number of
 * near-equal segments, each no larger than `maxPerPiece`.
 */
export function balancedCuts(count: number, maxPerPiece: number): number[] {
  const cap = Math.max(1, Math.floor(maxPerPiece));
  if (cap >= count) return [];
  const chunkCount = Math.ceil(count / cap);
  const base = Math.floor(count / chunkCount);
  const remainder = count % chunkCount;
  const cuts: number[] = [];
  let position = 0;
  for (let i = 0; i < chunkCount - 1; i += 1) {
    position += base + (i < remainder ? 1 : 0);
    cuts.push(position);
  }
  return cuts;
}

/** Cuts that make every baseplate piece fit the printer bed. */
export function autoCutsForBed(
  grid: GridInfo,
  bed: BedMm,
): { columnCuts: number[]; rowCuts: number[] } {
  const eps = 1e-9;
  const maxCols = Math.max(1, Math.floor((bed.width + eps) / GRID_MM));
  const maxRows = Math.max(1, Math.floor((bed.height + eps) / GRID_MM));
  return {
    columnCuts: balancedCuts(grid.cols, maxCols),
    rowCuts: balancedCuts(grid.rows, maxRows),
  };
}
