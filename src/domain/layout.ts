import { BOX_PALETTE } from './constants';
import type { Box, GridInfo, Rect } from './types';

export function isRectInGrid(rect: Rect, grid: GridInfo): boolean {
  return (
    Number.isInteger(rect.col) &&
    Number.isInteger(rect.row) &&
    Number.isInteger(rect.w) &&
    Number.isInteger(rect.d) &&
    rect.w >= 1 &&
    rect.d >= 1 &&
    rect.col >= 0 &&
    rect.row >= 0 &&
    rect.col + rect.w <= grid.cols &&
    rect.row + rect.d <= grid.rows
  );
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.col < b.col + b.w &&
    a.col + a.w > b.col &&
    a.row < b.row + b.d &&
    a.row + a.d > b.row
  );
}

export function rectCollides(rect: Rect, boxes: readonly Rect[], ignoreId?: string): boolean {
  for (const box of boxes) {
    if (ignoreId !== undefined && 'id' in box && (box as Box).id === ignoreId) continue;
    if (rectsOverlap(rect, box)) return true;
  }
  return false;
}

export function canPlaceRect(rect: Rect, grid: GridInfo, boxes: readonly Box[], ignoreId?: string): boolean {
  return isRectInGrid(rect, grid) && !rectCollides(rect, boxes, ignoreId);
}

/** Maximum width (cells) the box can grow to without moving or colliding, at its current depth. */
export function maxWidthFor(box: Box, grid: GridInfo, boxes: readonly Box[]): number {
  let best = box.w;
  for (let w = box.w + 1; box.col + w <= grid.cols; w += 1) {
    if (canPlaceRect({ ...box, w }, grid, boxes, box.id)) best = w;
    else break;
  }
  return best;
}

/** Maximum depth (cells) the box can grow to without moving or colliding, at its current width. */
export function maxDepthFor(box: Box, grid: GridInfo, boxes: readonly Box[]): number {
  let best = box.d;
  for (let d = box.d + 1; box.row + d <= grid.rows; d += 1) {
    if (canPlaceRect({ ...box, d }, grid, boxes, box.id)) best = d;
    else break;
  }
  return best;
}

export function shrinkBoxesToGrid(
  boxes: readonly Box[],
  grid: GridInfo,
): { boxes: Box[]; removed: Box[] } {
  const kept: Box[] = [];
  const removed: Box[] = [];
  for (const box of boxes) {
    if (isRectInGrid(box, grid)) kept.push(box);
    else removed.push(box);
  }
  return { boxes: kept, removed };
}

/** First free spot (row-major) for a box of the given footprint. */
export function findFreeSpot(
  grid: GridInfo,
  boxes: readonly Box[],
  w: number,
  d: number,
): { col: number; row: number } | null {
  if (w > grid.cols || d > grid.rows) return null;
  for (let row = 0; row <= grid.rows - d; row += 1) {
    for (let col = 0; col <= grid.cols - w; col += 1) {
      const rect: Rect = { col, row, w, d };
      if (!rectCollides(rect, boxes)) return { col, row };
    }
  }
  return null;
}

export function countUsedCells(boxes: readonly Pick<Box, 'w' | 'd'>[]): number {
  return boxes.reduce((sum, box) => sum + box.w * box.d, 0);
}

export function nextFreeColor(boxes: readonly Pick<Box, 'color'>[]): number {
  const counts = new Array<number>(BOX_PALETTE.length).fill(0);
  for (const box of boxes) {
    if (Number.isInteger(box.color) && box.color >= 0 && box.color < counts.length) {
      counts[box.color] += 1;
    }
  }
  let best = 0;
  for (let i = 1; i < counts.length; i += 1) {
    if (counts[i] < counts[best]) best = i;
  }
  return best;
}
