import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  createProject,
  freshState,
  loadState,
  nextProjectName,
  sanitizeState,
  saveState,
  type StorageLike,
} from './storage';
import type { Project } from './types';

const base: Project = createProject('База', 'p1', 1000);

function memoryStorage(initial?: Record<string, string>): StorageLike & { dump: () => Record<string, string> } {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    dump: () => Object.fromEntries(data),
  };
}

describe('defaults', () => {
  it('creates a default project with 440×350 place, center alignment and no boxes', () => {
    const project = createProject('Проект 1', 'p1', 1000);
    expect(project).toEqual({
      id: 'p1',
      name: 'Проект 1',
      createdAt: 1000,
      updatedAt: 1000,
      placeMm: { width: 440, depth: 350 },
      alignment: { h: 'center', v: 'center' },
      boxes: [],
      printerBedMm: { width: 220, height: 220 },
      columnCuts: [],
      rowCuts: [],
      connectable: true,
    });
    expect(freshState().projects).toHaveLength(1);
    expect(freshState().activeProjectId).not.toBeNull();
  });

  it('picks the first unused default project name', () => {
    expect(nextProjectName([])).toBe('Проект 1');
    expect(nextProjectName([{ name: 'Проект 1' }, { name: 'Проект 3' }])).toBe('Проект 2');
    expect(nextProjectName([{ name: 'Проект 1' }, { name: 'Проект 2' }])).toBe('Проект 3');
  });
});

describe('persistence', () => {
  it('round-trips state through storage', () => {
    const storage = memoryStorage();
    const state = freshState();
    state.projects[0].boxes.push({ id: 'b1', col: 0, row: 0, w: 2, d: 3, h: 6, color: 2 });
    state.projects[0].printerBedMm = { width: 256, height: 256 };
    state.projects[0].columnCuts = [5];
    state.projects[0].rowCuts = [4];
    state.projects[0].connectable = false;
    expect(saveState(storage, state)).toBe(true);
    expect(loadState(storage)).toEqual(state);
  });

  it('fills defaults for projects saved before bed/splits existed', () => {
    const legacy = {
      id: 'old',
      name: 'Старый',
      createdAt: 1,
      updatedAt: 1,
      placeMm: { width: 440, depth: 350 },
      alignment: { h: 'center', v: 'center' },
      boxes: [],
    };
    const state = sanitizeState({ projects: [legacy], activeProjectId: 'old' });
    expect(state).not.toBeNull();
    expect(state!.projects[0].printerBedMm).toEqual({ width: 220, height: 220 });
    expect(state!.projects[0].columnCuts).toEqual([]);
    expect(state!.projects[0].rowCuts).toEqual([]);
    expect(state!.projects[0].connectable).toBe(true);
  });

  it('sanitizes bad bed sizes, cuts and connectable values', () => {
    const raw = {
      ...base,
      printerBedMm: { width: 10, height: 5000 },
      columnCuts: [5, 5, 99, 0, 2.5, 'x'],
      rowCuts: [7],
      connectable: 'nope',
    };
    const state = sanitizeState({ projects: [raw], activeProjectId: 'p1' });
    expect(state!.projects[0].printerBedMm).toEqual({ width: 220, height: 220 });
    expect(state!.projects[0].columnCuts).toEqual([5]);
    expect(state!.projects[0].rowCuts).toEqual([7]);
    expect(state!.projects[0].connectable).toBe(true);
  });

  it('returns fresh state when storage is empty, broken or unavailable', () => {
    expect(loadState(memoryStorage()).projects).toHaveLength(1);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: '{not json' })).projects).toHaveLength(1);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ projects: [] }) })).projects).toHaveLength(1);
    expect(loadState(null).projects).toHaveLength(1);
  });

  it('returns false instead of throwing when storage rejects writes', () => {
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveState(failing, freshState())).toBe(false);
  });
});

describe('sanitizing', () => {
  it('drops invalid projects and falls back to the first active project', () => {
    const state = sanitizeState({
      projects: [base, { ...base, id: 'p2', placeMm: { width: 10, depth: 350 } }, { ...base, id: 'p3', alignment: { h: 'left', v: 'weird' } }],
      activeProjectId: 'nope',
    });
    expect(state).not.toBeNull();
    expect(state!.projects.map((p) => p.id)).toEqual(['p1']);
    expect(state!.activeProjectId).toBe('p1');
    expect(sanitizeState(null)).toBeNull();
    expect(sanitizeState({ projects: [] })).toBeNull();
  });

  it('drops boxes outside the grid, overlapping boxes and bad heights', () => {
    const raw = {
      ...base,
      boxes: [
        { id: 'ok', col: 0, row: 0, w: 2, d: 2, h: 3, color: 1 },
        { id: 'overlap', col: 1, row: 1, w: 2, d: 2, h: 3, color: 1 },
        { id: 'outside', col: 9, row: 0, w: 3, d: 1, h: 3, color: 0 },
        { id: 'short', col: 5, row: 5, w: 1, d: 1, h: 1, color: 0 },
        { id: 'tall', col: 6, row: 6, w: 1, d: 1, h: 21, color: 0 },
        { id: 'badcolor', col: 7, row: 7, w: 1, d: 1, h: 2, color: 99 },
      ],
    };
    const state = sanitizeState({ projects: [raw], activeProjectId: 'p1' });
    expect(state!.projects[0].boxes.map((b) => b.id)).toEqual(['ok', 'badcolor']);
    expect(state!.projects[0].boxes[1].color).toBe(0);
  });

  it('keeps unique project ids only', () => {
    const state = sanitizeState({ projects: [base, base], activeProjectId: 'p1' });
    expect(state!.projects).toHaveLength(1);
  });
});
