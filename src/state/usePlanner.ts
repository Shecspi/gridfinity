import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pluralRu } from '../domain/format';
import { countUsedCells } from '../domain/layout';
import {
  addBox,
  colorForNewBox,
  deleteBox,
  duplicateBox,
  gridOf,
  layoutOf,
  setAlignment as applyAlignment,
  setConnectable as applyConnectable,
  setCuts as applyCuts,
  setPlaceDim,
  setPrinterBedDim as applyBedDim,
  toggleColumnCut as applyToggleColumnCut,
  toggleRowCut as applyToggleRowCut,
  updateBox,
} from '../domain/projectContent';
import { autoCutsForBed, computePieces, countClips } from '../domain/split';
import {
  createProject,
  loadState,
  newId,
  nextProjectName,
  safeLocalStorage,
  saveState,
  type StorageLike,
} from '../domain/storage';
import type {
  Alignment,
  LayoutSnapshot,
  PersistedState,
  Project,
  Rect,
} from '../domain/types';
import { sortBoxesForExport } from '../domain/export';

const MAX_HISTORY = 100;
const COALESCE_MS = 700;

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
}

function removedBoxesToast(count: number): string {
  if (count === 1) return 'Удалён 1 бокс';
  return `Удалено ${count} ${pluralRu(count, ['бокс', 'бокса', 'боксов'])}`;
}

function applyLayoutSnapshot(project: Project, layout: LayoutSnapshot, now: number): Project {
  return {
    ...project,
    placeMm: layout.placeMm,
    alignment: layout.alignment,
    boxes: layout.boxes,
    printerBedMm: layout.printerBedMm,
    columnCuts: layout.columnCuts,
    rowCuts: layout.rowCuts,
    connectable: layout.connectable,
    updatedAt: now,
  };
}

export function usePlanner() {
  const initialRef = useRef<{ state: PersistedState; storage: StorageLike | null } | null>(null);
  if (initialRef.current === null) {
    const storage = safeLocalStorage();
    initialRef.current = { state: loadState(storage), storage };
  }
  const storage = initialRef.current.storage;

  const [projects, setProjects] = useState<Project[]>(initialRef.current.state.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    initialRef.current.state.activeProjectId ?? initialRef.current.state.projects[0].id,
  );
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [past, setPast] = useState<LayoutSnapshot[]>([]);
  const [future, setFuture] = useState<LayoutSnapshot[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const coalesceRef = useRef<{ key: string; at: number } | null>(null);

  const activeProject = projects.find((project) => project.id === activeProjectId) ?? projects[0];
  const layout = useMemo(() => layoutOf(activeProject), [activeProject]);
  const grid = useMemo(() => gridOf(layout), [layout]);
  const selectedBox = useMemo(
    () => activeProject.boxes.find((box) => box.id === selectedBoxId) ?? null,
    [activeProject.boxes, selectedBoxId],
  );
  const usedCells = useMemo(() => countUsedCells(activeProject.boxes), [activeProject.boxes]);
  const freeCells = grid.cols * grid.rows - usedCells;
  const pieces = useMemo(
    () => computePieces(grid, layout.columnCuts, layout.rowCuts),
    [grid, layout.columnCuts, layout.rowCuts],
  );
  const clipsCount = useMemo(
    () => countClips(grid, layout.columnCuts, layout.rowCuts, layout.connectable),
    [grid, layout.columnCuts, layout.rowCuts, layout.connectable],
  );
  const selectedBoxNumber = useMemo(() => {
    if (!selectedBox) return null;
    const sorted = sortBoxesForExport(activeProject.boxes);
    const index = sorted.findIndex((box) => box.id === selectedBox.id);
    return index === -1 ? null : index + 1;
  }, [activeProject.boxes, selectedBox]);

  useEffect(() => {
    if (!storage) return;
    saveState(storage, { projects, activeProjectId });
  }, [projects, activeProjectId, storage]);

  useEffect(() => {
    if (selectedBoxId !== null && !activeProject.boxes.some((box) => box.id === selectedBoxId)) {
      setSelectedBoxId(null);
    }
  }, [activeProject.boxes, selectedBoxId]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback((title: string, description?: string) => {
    const id = newId();
    setToasts((prev) => [...prev.slice(-2), { id, title, description }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 6500);
  }, []);

  const commit = (next: LayoutSnapshot, options?: { coalesceKey?: string }): void => {
    if (next === layout) return;
    const now = Date.now();
    const key = options?.coalesceKey;
    const coalesce =
      key !== undefined &&
      coalesceRef.current !== null &&
      coalesceRef.current.key === key &&
      now - coalesceRef.current.at < COALESCE_MS;
    if (!coalesce) {
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), layout]);
    }
    coalesceRef.current = key !== undefined ? { key, at: now } : null;
    setFuture([]);
    setProjects((prev) =>
      prev.map((project) =>
        project.id === activeProjectId ? applyLayoutSnapshot(project, next, now) : project,
      ),
    );
  };

  const resetHistory = (): void => {
    setPast([]);
    setFuture([]);
    coalesceRef.current = null;
  };

  const undo = useCallback((): void => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    coalesceRef.current = null;
    setPast(past.slice(0, -1));
    setFuture([...future, layout]);
    setProjects((prev) =>
      prev.map((project) =>
        project.id === activeProjectId
          ? applyLayoutSnapshot(project, previous, Date.now())
          : project,
      ),
    );
  }, [past, future, layout, activeProjectId]);

  const redo = useCallback((): void => {
    if (future.length === 0) return;
    const next = future[future.length - 1];
    coalesceRef.current = null;
    setFuture(future.slice(0, -1));
    setPast([...past, layout]);
    setProjects((prev) =>
      prev.map((project) =>
        project.id === activeProjectId ? applyLayoutSnapshot(project, next, Date.now()) : project,
      ),
    );
  }, [past, future, layout, activeProjectId]);

  const setPlaceDimension = (axis: 'width' | 'depth', value: number): void => {
    const result = setPlaceDim(layout, axis, value);
    if (!result) return;
    if (result.layout === layout) return;
    commit(result.layout, { coalesceKey: `place-${axis}` });
    if (result.removed.length > 0) {
      const count = result.removed.length;
      pushToast(
        removedBoxesToast(count),
        count === 1
          ? 'Не поместился в новое Место. Ctrl+Z вернёт его.'
          : 'Не поместились в новое Место. Ctrl+Z вернёт их.',
      );
    }
  };

  const setAlignment = (alignment: Alignment): void => {
    commit(applyAlignment(layout, alignment));
  };

  const setPrinterBedDim = (axis: 'width' | 'height', value: number): void => {
    const next = applyBedDim(layout, axis, value);
    if (next !== layout) commit(next, { coalesceKey: `bed-${axis}` });
  };

  const toggleColumnCut = (boundary: number): void => {
    const next = applyToggleColumnCut(layout, boundary);
    if (next !== layout) commit(next);
  };

  const toggleRowCut = (boundary: number): void => {
    const next = applyToggleRowCut(layout, boundary);
    if (next !== layout) commit(next);
  };

  const setConnectable = (value: boolean): void => {
    const next = applyConnectable(layout, value);
    if (next !== layout) commit(next);
  };

  const autoSplitForBed = (): void => {
    const cuts = autoCutsForBed(grid, layout.printerBedMm);
    const next = applyCuts(layout, cuts);
    if (next !== layout) commit(next);
  };

  const createBox = (rect: Rect): void => {
    const result = addBox(layout, rect, newId(), colorForNewBox(layout));
    if (!result) return;
    commit(result.layout);
    setSelectedBoxId(result.box.id);
  };

  const moveBox = (id: string, col: number, row: number): void => {
    const result = updateBox(layout, id, { col, row });
    if (result.changed) commit(result.layout);
  };

  const resizeBox = (id: string, rect: Rect): void => {
    const result = updateBox(layout, id, rect);
    if (result.changed) commit(result.layout);
  };

  const setBoxWidth = (id: string, w: number): void => {
    const result = updateBox(layout, id, { w });
    if (result.changed) commit(result.layout, { coalesceKey: `w-${id}` });
  };

  const setBoxDepth = (id: string, d: number): void => {
    const result = updateBox(layout, id, { d });
    if (result.changed) commit(result.layout, { coalesceKey: `d-${id}` });
  };

  const setBoxHeight = (id: string, h: number): void => {
    const result = updateBox(layout, id, { h });
    if (result.changed) commit(result.layout, { coalesceKey: `h-${id}` });
  };

  const removeBox = (id: string): void => {
    const result = deleteBox(layout, id);
    if (!result.changed) return;
    commit(result.layout);
    if (selectedBoxId === id) setSelectedBoxId(null);
  };

  const duplicate = (id: string): void => {
    const result = duplicateBox(layout, id, newId());
    if (!result.box) {
      pushToast('Нет свободного места', 'Для копии не нашлось свободного места на сетке.');
      return;
    }
    commit(result.layout);
    setSelectedBoxId(result.box.id);
  };

  const selectBox = (id: string | null): void => {
    setSelectedBoxId(id);
  };

  const createNewProject = (): void => {
    const project = createProject(nextProjectName(projects));
    setProjects((prev) => [...prev, project]);
    setActiveProjectId(project.id);
    setSelectedBoxId(null);
    resetHistory();
  };

  const openProject = (id: string): void => {
    if (id === activeProjectId || !projects.some((project) => project.id === id)) return;
    setActiveProjectId(id);
    setSelectedBoxId(null);
    resetHistory();
  };

  const renameProject = (id: string, rawName: string): void => {
    const name = rawName.trim().slice(0, 80);
    if (!name) return;
    setProjects((prev) =>
      prev.map((project) =>
        project.id === id ? { ...project, name, updatedAt: Date.now() } : project,
      ),
    );
  };

  const deleteProject = (id: string): void => {
    let remaining = projects.filter((project) => project.id !== id);
    if (remaining.length === 0) {
      const fresh = createProject(nextProjectName([]));
      remaining = [fresh];
      setProjects(remaining);
      setActiveProjectId(fresh.id);
      setSelectedBoxId(null);
      resetHistory();
      return;
    }
    const deletingActive = id === activeProjectId;
    setProjects(remaining);
    if (deletingActive) {
      setActiveProjectId(remaining[0].id);
      setSelectedBoxId(null);
      resetHistory();
    }
  };

  return {
    projects,
    activeProject,
    activeProjectId,
    layout,
    grid,
    selectedBox,
    selectedBoxId,
    selectedBoxNumber,
    usedCells,
    freeCells,
    pieces,
    clipsCount,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    toasts,
    pushToast,
    dismissToast,
    setPlaceDimension,
    setAlignment,
    setPrinterBedDim,
    toggleColumnCut,
    toggleRowCut,
    setConnectable,
    autoSplitForBed,
    createBox,
    moveBox,
    resizeBox,
    setBoxWidth,
    setBoxDepth,
    setBoxHeight,
    removeBox,
    duplicate,
    selectBox,
    undo,
    redo,
    createNewProject,
    openProject,
    renameProject,
    deleteProject,
  };
}

export type PlannerApi = ReturnType<typeof usePlanner>;
