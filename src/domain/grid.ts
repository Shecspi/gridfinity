import {
  GRID_MM,
  MAX_BED_MM,
  MAX_PLACE_CELLS,
  MAX_PLACE_MM,
  MIN_BED_MM,
  MIN_PLACE_MM,
  PLACE_DECIMALS,
} from './constants';
import type { Alignment, GridInfo, HorizontalAlign, InsetsMm, VerticalAlign } from './types';

const EPS = 1e-9;

export function isValidPlaceDim(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_PLACE_MM - EPS && value <= MAX_PLACE_MM + EPS;
}

export function roundPlaceDim(value: number): number {
  const factor = 10 ** PLACE_DECIMALS;
  return Math.round(value * factor) / factor;
}

export function computeGrid(widthMm: number, depthMm: number): GridInfo {
  const cols = Math.min(MAX_PLACE_CELLS, Math.max(1, Math.floor((widthMm + EPS) / GRID_MM)));
  const rows = Math.min(MAX_PLACE_CELLS, Math.max(1, Math.floor((depthMm + EPS) / GRID_MM)));
  const gridWidthMm = cols * GRID_MM;
  const gridDepthMm = rows * GRID_MM;
  return {
    cols,
    rows,
    gridWidthMm,
    gridDepthMm,
    leftoverWidthMm: Math.max(0, roundPlaceDim(widthMm - gridWidthMm)),
    leftoverDepthMm: Math.max(0, roundPlaceDim(depthMm - gridDepthMm)),
  };
}

export type PlaceParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export function isValidBedDim(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_BED_MM - EPS && value <= MAX_BED_MM + EPS;
}

function parseMmInput(raw: string, min: number, max: number, isValid: (v: number) => boolean): PlaceParseResult {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return { ok: false, error: 'Укажите размер в миллиметрах' };
  if (!/^\d+(\.\d+)?$/.test(normalized)) return { ok: false, error: 'Введите число в миллиметрах' };
  const value = roundPlaceDim(Number.parseFloat(normalized));
  if (!isValid(value)) {
    return { ok: false, error: `От ${min} до ${max} мм` };
  }
  return { ok: true, value };
}

export function parsePlaceInput(raw: string): PlaceParseResult {
  return parseMmInput(raw, MIN_PLACE_MM, MAX_PLACE_MM, isValidPlaceDim);
}

export function parseBedInput(raw: string): PlaceParseResult {
  return parseMmInput(raw, MIN_BED_MM, MAX_BED_MM, isValidBedDim);
}

function splitAxis(leftover: number, position: 'start' | 'center' | 'end'): { start: number; end: number } {
  if (position === 'start') return { start: 0, end: leftover };
  if (position === 'center') return { start: leftover / 2, end: leftover / 2 };
  return { start: leftover, end: 0 };
}

/**
 * Offsets of the grid inside the place, in millimetres, for a given alignment.
 */
export function computeInsetsMm(grid: GridInfo, alignment: Alignment): InsetsMm {
  const horizontal: 'start' | 'center' | 'end' =
    alignment.h === 'left' ? 'start' : alignment.h === 'center' ? 'center' : 'end';
  const vertical: 'start' | 'center' | 'end' =
    alignment.v === 'top' ? 'start' : alignment.v === 'center' ? 'center' : 'end';
  const hx = splitAxis(grid.leftoverWidthMm, horizontal);
  const vy = splitAxis(grid.leftoverDepthMm, vertical);
  return { left: hx.start, right: hx.end, top: vy.start, bottom: vy.end };
}

export const ALIGNMENT_H_VALUES: readonly HorizontalAlign[] = ['left', 'center', 'right'];
export const ALIGNMENT_V_VALUES: readonly VerticalAlign[] = ['top', 'center', 'bottom'];

export function alignmentTitle(h: HorizontalAlign, v: VerticalAlign): string {
  const horizontal: Record<HorizontalAlign, string> = {
    left: 'слева',
    center: 'по центру',
    right: 'справа',
  };
  const vertical: Record<VerticalAlign, string> = {
    top: 'сверху',
    center: 'посередине',
    bottom: 'снизу',
  };
  if (h === 'center' && v === 'center') return 'по центру';
  if (h === 'center') return `${vertical[v]} по центру`;
  if (v === 'center') return `${horizontal[h]} посередине`;
  return `${horizontal[h]} ${vertical[v]}`;
}

export function alignmentAriaLabel(h: HorizontalAlign, v: VerticalAlign): string {
  const horizontal: Record<HorizontalAlign, string> = {
    left: 'слева',
    center: 'по центру',
    right: 'справа',
  };
  const vertical: Record<VerticalAlign, string> = {
    top: 'сверху',
    center: 'посередине',
    bottom: 'снизу',
  };
  return `${capitalize(horizontal[h])} ${vertical[v]}`;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function isHorizontalAlign(value: unknown): value is HorizontalAlign {
  return value === 'left' || value === 'center' || value === 'right';
}

export function isVerticalAlign(value: unknown): value is VerticalAlign {
  return value === 'top' || value === 'center' || value === 'bottom';
}
