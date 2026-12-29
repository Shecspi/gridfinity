import {
  BOX_PALETTE,
  DEFAULT_BED_HEIGHT_MM,
  DEFAULT_BED_WIDTH_MM,
  DEFAULT_PLACE_DEPTH_MM,
  DEFAULT_PLACE_WIDTH_MM,
  MAX_HEIGHT_UNITS,
  MIN_HEIGHT_UNITS,
} from './constants';
import { computeGrid, isHorizontalAlign, isVerticalAlign, isValidBedDim, isValidPlaceDim, roundPlaceDim } from './grid';
import { isRectInGrid, rectsOverlap } from './layout';
import { normalizeCuts } from './split';
import type { Box, PersistedState, Project } from './types';

export const STORAGE_KEY = 'gridfinity.projects.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nextProjectName(projects: readonly Pick<Project, 'name'>[]): string {
  const used = new Set(projects.map((p) => p.name));
  for (let i = 1; ; i += 1) {
    const candidate = `Проект ${i}`;
    if (!used.has(candidate)) return candidate;
  }
}

export function createProject(name: string, id: string = newId(), now: number = Date.now()): Project {
  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
    placeMm: { width: DEFAULT_PLACE_WIDTH_MM, depth: DEFAULT_PLACE_DEPTH_MM },
    alignment: { h: 'center', v: 'center' },
    boxes: [],
    printerBedMm: { width: DEFAULT_BED_WIDTH_MM, height: DEFAULT_BED_HEIGHT_MM },
    columnCuts: [],
    rowCuts: [],
    connectable: true,
  };
}

export function freshState(): PersistedState {
  const project = createProject('Проект 1');
  return { projects: [project], activeProjectId: project.id };
}

function sanitizeBoxes(raw: unknown, cols: number, rows: number): Box[] {
  if (!Array.isArray(raw)) return [];
  const grid = { cols, rows, gridWidthMm: cols * 42, gridDepthMm: rows * 42, leftoverWidthMm: 0, leftoverDepthMm: 0 };
  const boxes: Box[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const candidate: Box = {
      id: typeof r.id === 'string' && r.id.length > 0 && !seenIds.has(r.id) ? r.id : newId(),
      col: Number(r.col),
      row: Number(r.row),
      w: Number(r.w),
      d: Number(r.d),
      h: Number(r.h),
      color: Number.isInteger(r.color) && Number(r.color) >= 0 && Number(r.color) < BOX_PALETTE.length ? Number(r.color) : 0,
    };
    if (
      !Number.isInteger(candidate.col) ||
      !Number.isInteger(candidate.row) ||
      !Number.isInteger(candidate.w) ||
      !Number.isInteger(candidate.d) ||
      !Number.isInteger(candidate.h) ||
      candidate.h < MIN_HEIGHT_UNITS ||
      candidate.h > MAX_HEIGHT_UNITS
    ) {
      continue;
    }
    if (!isRectInGrid(candidate, grid)) continue;
    if (boxes.some((other) => rectsOverlap(candidate, other))) continue;
    seenIds.add(candidate.id);
    boxes.push(candidate);
  }
  return boxes;
}

export function sanitizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || typeof r.name !== 'string') return null;
  const place = r.placeMm as Record<string, unknown> | undefined;
  if (!place || typeof place !== 'object') return null;
  const width = roundPlaceDim(Number(place.width));
  const depth = roundPlaceDim(Number(place.depth));
  if (!isValidPlaceDim(width) || !isValidPlaceDim(depth)) return null;
  const alignment = r.alignment as Record<string, unknown> | undefined;
  if (!alignment || typeof alignment !== 'object') return null;
  if (!isHorizontalAlign(alignment.h) || !isVerticalAlign(alignment.v)) return null;
  const grid = computeGrid(width, depth);
  const now = Date.now();

  const bed = r.printerBedMm as Record<string, unknown> | undefined;
  let bedWidth = bed ? roundPlaceDim(Number(bed.width)) : DEFAULT_BED_WIDTH_MM;
  let bedHeight = bed ? roundPlaceDim(Number(bed.height)) : DEFAULT_BED_HEIGHT_MM;
  if (!isValidBedDim(bedWidth)) bedWidth = DEFAULT_BED_WIDTH_MM;
  if (!isValidBedDim(bedHeight)) bedHeight = DEFAULT_BED_HEIGHT_MM;

  const rawColumnCuts = Array.isArray(r.columnCuts) ? r.columnCuts.map(Number) : [];
  const rawRowCuts = Array.isArray(r.rowCuts) ? r.rowCuts.map(Number) : [];

  return {
    id: r.id,
    name: r.name.trim() || 'Проект',
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : now,
    placeMm: { width, depth },
    alignment: { h: alignment.h, v: alignment.v },
    boxes: sanitizeBoxes(r.boxes, grid.cols, grid.rows),
    printerBedMm: { width: bedWidth, height: bedHeight },
    columnCuts: normalizeCuts(rawColumnCuts, grid.cols),
    rowCuts: normalizeCuts(rawRowCuts, grid.rows),
    connectable: typeof r.connectable === 'boolean' ? r.connectable : true,
  };
}

export function sanitizeState(raw: unknown): PersistedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.projects)) return null;
  const projects: Project[] = [];
  const seen = new Set<string>();
  for (const item of r.projects) {
    const project = sanitizeProject(item);
    if (!project || seen.has(project.id)) continue;
    seen.add(project.id);
    projects.push(project);
  }
  if (projects.length === 0) return null;
  const activeProjectId =
    typeof r.activeProjectId === 'string' && projects.some((p) => p.id === r.activeProjectId)
      ? r.activeProjectId
      : projects[0].id;
  return { projects, activeProjectId };
}

export function loadState(storage: StorageLike | null = safeLocalStorage()): PersistedState {
  if (!storage) return freshState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    const parsed: unknown = JSON.parse(raw);
    return sanitizeState(parsed) ?? freshState();
  } catch {
    return freshState();
  }
}

export function saveState(storage: StorageLike | null, state: PersistedState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    const probe = '__gridfinity_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}
