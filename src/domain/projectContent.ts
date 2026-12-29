import {
  DEFAULT_BED_HEIGHT_MM,
  DEFAULT_BED_WIDTH_MM,
  DEFAULT_BOX_HEIGHT_UNITS,
  DEFAULT_PLACE_DEPTH_MM,
  DEFAULT_PLACE_WIDTH_MM,
  MAX_HEIGHT_UNITS,
  MIN_HEIGHT_UNITS,
} from './constants';
import { computeGrid, isValidBedDim, isValidPlaceDim, roundPlaceDim } from './grid';
import { canPlaceRect, findFreeSpot, isRectInGrid, nextFreeColor, shrinkBoxesToGrid } from './layout';
import { normalizeCuts } from './split';
import type { Alignment, Box, LayoutSnapshot, Project, Rect } from './types';

export function emptyLayout(): LayoutSnapshot {
  return {
    placeMm: { width: DEFAULT_PLACE_WIDTH_MM, depth: DEFAULT_PLACE_DEPTH_MM },
    alignment: { h: 'center', v: 'center' },
    boxes: [],
    printerBedMm: { width: DEFAULT_BED_WIDTH_MM, height: DEFAULT_BED_HEIGHT_MM },
    columnCuts: [],
    rowCuts: [],
    connectable: true,
  };
}

export function layoutOf(
  project: Pick<Project, 'placeMm' | 'alignment' | 'boxes'> &
    Partial<Pick<Project, 'printerBedMm' | 'columnCuts' | 'rowCuts' | 'connectable'>>,
): LayoutSnapshot {
  const defaults = emptyLayout();
  return {
    placeMm: { ...project.placeMm },
    alignment: { ...project.alignment },
    boxes: project.boxes,
    printerBedMm: project.printerBedMm ? { ...project.printerBedMm } : defaults.printerBedMm,
    columnCuts: project.columnCuts ? [...project.columnCuts] : [],
    rowCuts: project.rowCuts ? [...project.rowCuts] : [],
    connectable: project.connectable ?? true,
  };
}

export function gridOf(layout: Pick<LayoutSnapshot, 'placeMm'>) {
  return computeGrid(layout.placeMm.width, layout.placeMm.depth);
}

export function setPlaceDim(
  layout: LayoutSnapshot,
  axis: 'width' | 'depth',
  value: number,
): { layout: LayoutSnapshot; removed: Box[] } | null {
  const rounded = roundPlaceDim(value);
  if (!isValidPlaceDim(rounded)) return null;
  if (layout.placeMm[axis] === rounded) return { layout, removed: [] };
  const placeMm = { ...layout.placeMm, [axis]: rounded };
  const grid = computeGrid(placeMm.width, placeMm.depth);
  const { boxes, removed } = shrinkBoxesToGrid(layout.boxes, grid);
  return {
    layout: {
      ...layout,
      placeMm,
      boxes,
      columnCuts: normalizeCuts(layout.columnCuts, grid.cols),
      rowCuts: normalizeCuts(layout.rowCuts, grid.rows),
    },
    removed,
  };
}

function toggleSorted(cuts: readonly number[], boundary: number): number[] {
  return cuts.includes(boundary) ? cuts.filter((cut) => cut !== boundary) : [...cuts, boundary].sort((a, b) => a - b);
}

export function toggleColumnCut(layout: LayoutSnapshot, boundary: number): LayoutSnapshot {
  const grid = gridOf(layout);
  if (!Number.isInteger(boundary) || boundary < 1 || boundary > grid.cols - 1) return layout;
  return { ...layout, columnCuts: toggleSorted(layout.columnCuts, boundary) };
}

export function toggleRowCut(layout: LayoutSnapshot, boundary: number): LayoutSnapshot {
  const grid = gridOf(layout);
  if (!Number.isInteger(boundary) || boundary < 1 || boundary > grid.rows - 1) return layout;
  return { ...layout, rowCuts: toggleSorted(layout.rowCuts, boundary) };
}

export function setPrinterBedDim(
  layout: LayoutSnapshot,
  axis: 'width' | 'height',
  value: number,
): LayoutSnapshot {
  const rounded = roundPlaceDim(value);
  if (!isValidBedDim(rounded)) return layout;
  if (layout.printerBedMm[axis] === rounded) return layout;
  return { ...layout, printerBedMm: { ...layout.printerBedMm, [axis]: rounded } };
}

export function setConnectable(layout: LayoutSnapshot, connectable: boolean): LayoutSnapshot {
  if (layout.connectable === connectable) return layout;
  return { ...layout, connectable };
}

export function setCuts(
  layout: LayoutSnapshot,
  cuts: { columnCuts: readonly number[]; rowCuts: readonly number[] },
): LayoutSnapshot {
  const grid = gridOf(layout);
  const columnCuts = normalizeCuts(cuts.columnCuts, grid.cols);
  const rowCuts = normalizeCuts(cuts.rowCuts, grid.rows);
  const same =
    columnCuts.length === layout.columnCuts.length &&
    rowCuts.length === layout.rowCuts.length &&
    columnCuts.every((cut, index) => cut === layout.columnCuts[index]) &&
    rowCuts.every((cut, index) => cut === layout.rowCuts[index]);
  if (same) return layout;
  return { ...layout, columnCuts, rowCuts };
}

export function setAlignment(layout: LayoutSnapshot, alignment: Alignment): LayoutSnapshot {
  if (layout.alignment.h === alignment.h && layout.alignment.v === alignment.v) return layout;
  return { ...layout, alignment: { ...alignment } };
}

export function addBox(
  layout: LayoutSnapshot,
  rect: Rect,
  id: string,
  color: number,
): { layout: LayoutSnapshot; box: Box } | null {
  const grid = gridOf(layout);
  if (!canPlaceRect(rect, grid, layout.boxes)) return null;
  const box: Box = {
    id,
    col: rect.col,
    row: rect.row,
    w: rect.w,
    d: rect.d,
    h: DEFAULT_BOX_HEIGHT_UNITS,
    color,
  };
  return { layout: { ...layout, boxes: [...layout.boxes, box] }, box };
}

export type BoxPatch = Partial<Rect> & { h?: number };

/**
 * Apply a geometry patch to a box. Returns the same layout reference when the
 * patch is invalid or changes nothing.
 */
export function updateBox(
  layout: LayoutSnapshot,
  id: string,
  patch: BoxPatch,
): { layout: LayoutSnapshot; changed: boolean } {
  const index = layout.boxes.findIndex((b) => b.id === id);
  if (index === -1) return { layout, changed: false };
  const current = layout.boxes[index];
  const next: Box = {
    ...current,
    col: patch.col ?? current.col,
    row: patch.row ?? current.row,
    w: patch.w ?? current.w,
    d: patch.d ?? current.d,
    h: patch.h ?? current.h,
  };
  if (
    !Number.isInteger(next.h) ||
    next.h < MIN_HEIGHT_UNITS ||
    next.h > MAX_HEIGHT_UNITS ||
    next.w < 1 ||
    next.d < 1
  ) {
    return { layout, changed: false };
  }
  if (next.col === current.col && next.row === current.row && next.w === current.w && next.d === current.d && next.h === current.h) {
    return { layout, changed: false };
  }
  if (!isRectInGrid(next, gridOf(layout)) || !canPlaceRect(next, gridOf(layout), layout.boxes, id)) {
    return { layout, changed: false };
  }
  const boxes = layout.boxes.slice();
  boxes[index] = next;
  return { layout: { ...layout, boxes }, changed: true };
}

export function deleteBox(layout: LayoutSnapshot, id: string): { layout: LayoutSnapshot; changed: boolean } {
  const boxes = layout.boxes.filter((b) => b.id !== id);
  if (boxes.length === layout.boxes.length) return { layout, changed: false };
  return { layout: { ...layout, boxes }, changed: true };
}

export function duplicateBox(
  layout: LayoutSnapshot,
  id: string,
  newId: string,
): { layout: LayoutSnapshot; box: Box | null } {
  const source = layout.boxes.find((b) => b.id === id);
  if (!source) return { layout, box: null };
  const grid = gridOf(layout);
  const spot = findFreeSpot(grid, layout.boxes, source.w, source.d);
  if (!spot) return { layout, box: null };
  const copy: Box = { ...source, id: newId, col: spot.col, row: spot.row };
  return { layout: { ...layout, boxes: [...layout.boxes, copy] }, box: copy };
}

export function colorForNewBox(layout: Pick<LayoutSnapshot, 'boxes'>): number {
  return nextFreeColor(layout.boxes);
}
