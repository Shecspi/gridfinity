import * as React from 'react';
import { BOX_PALETTE, GRID_MM } from '@/domain/constants';
import { fmtNum } from '@/domain/format';
import { alignmentTitle, computeInsetsMm } from '@/domain/grid';
import { canPlaceRect } from '@/domain/layout';
import type { Alignment, Box, GridInfo, PlaceMm, Rect } from '@/domain/types';
import { cn } from '@/lib/utils';

interface PlannerCanvasProps {
  grid: GridInfo;
  placeMm: PlaceMm;
  alignment: Alignment;
  boxes: Box[];
  selectedBoxId: string | null;
  onSelectBox: (id: string | null) => void;
  onCreateBox: (rect: Rect) => void;
  onMoveBox: (id: string, col: number, row: number) => void;
  onResizeBox: (id: string, rect: Rect) => void;
}

type Handle = 'tl' | 'tr' | 'bl' | 'br';

interface DragSession {
  kind: 'create' | 'move' | 'resize';
  pointerId: number;
  startCell: { col: number; row: number };
  boxId?: string;
  handle?: Handle;
  origin?: Rect;
  grabOffset?: { dc: number; dr: number };
  current: Rect | null;
  candidateValid: boolean;
  moved: boolean;
}

const HANDLES: readonly Handle[] = ['tl', 'tr', 'bl', 'br'];
const MAX_CELL_PX = 56;
const MIN_CANVAS_PX = 120;

export function PlannerCanvas({
  grid,
  placeMm,
  alignment,
  boxes,
  selectedBoxId,
  onSelectBox,
  onCreateBox,
  onMoveBox,
  onResizeBox,
}: PlannerCanvasProps) {
  const canvasRef = React.useRef<HTMLElement | null>(null);
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const sessionRef = React.useRef<DragSession | null>(null);
  const [canvasSize, setCanvasSize] = React.useState({ width: 0, height: 0 });
  const [drag, setDrag] = React.useState<DragSession | null>(null);

  React.useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const update = () => {
      setCanvasSize({ width: element.clientWidth, height: element.clientHeight });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hasSize = canvasSize.width > 20 && canvasSize.height > 20;
  const padX = 72;
  const padY = 84;
  const maxW = Math.max(MIN_CANVAS_PX, canvasSize.width - padX * 2);
  const maxH = Math.max(MIN_CANVAS_PX, canvasSize.height - padY * 2);
  const pxPerMm = hasSize
    ? Math.min(maxW / placeMm.width, maxH / placeMm.depth, MAX_CELL_PX / GRID_MM)
    : 1;
  const cellPx = pxPerMm * GRID_MM;
  const placePxW = placeMm.width * pxPerMm;
  const placePxH = placeMm.depth * pxPerMm;
  const insets = computeInsetsMm(grid, alignment);
  const gridPxW = grid.cols * cellPx;
  const gridPxH = grid.rows * cellPx;

  const cellAt = React.useCallback(
    (clientX: number, clientY: number): { col: number; row: number } => {
      const element = gridRef.current;
      if (!element) return { col: 0, row: 0 };
      const rect = element.getBoundingClientRect();
      const cw = rect.width / grid.cols;
      const ch = rect.height / grid.rows;
      const col = Math.min(grid.cols - 1, Math.max(0, Math.floor((clientX - rect.left) / cw)));
      const row = Math.min(grid.rows - 1, Math.max(0, Math.floor((clientY - rect.top) / ch)));
      return { col, row };
    },
    [grid.cols, grid.rows],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    const boxElement = target.closest<HTMLElement>('[data-box-id]');
    const handleElement = target.closest<HTMLElement>('[data-handle]');
    const cell = cellAt(event.clientX, event.clientY);
    let session: DragSession | null = null;

    if (boxElement && handleElement && selectedBoxId === boxElement.dataset.boxId) {
      const box = boxes.find((item) => item.id === boxElement.dataset.boxId);
      if (!box) return;
      const origin: Rect = { col: box.col, row: box.row, w: box.w, d: box.d };
      const handle = handleElement.dataset.handle as Handle;
      session = {
        kind: 'resize',
        pointerId: event.pointerId,
        startCell: cell,
        boxId: box.id,
        handle,
        origin,
        current: origin,
        candidateValid: true,
        moved: false,
      };
    } else if (boxElement) {
      const box = boxes.find((item) => item.id === boxElement.dataset.boxId);
      if (!box) return;
      onSelectBox(box.id);
      const origin: Rect = { col: box.col, row: box.row, w: box.w, d: box.d };
      session = {
        kind: 'move',
        pointerId: event.pointerId,
        startCell: cell,
        boxId: box.id,
        origin,
        grabOffset: { dc: cell.col - box.col, dr: cell.row - box.row },
        current: origin,
        candidateValid: true,
        moved: false,
      };
    } else {
      onSelectBox(null);
      const rect: Rect = { col: cell.col, row: cell.row, w: 1, d: 1 };
      session = {
        kind: 'create',
        pointerId: event.pointerId,
        startCell: cell,
        current: rect,
        candidateValid: true,
        moved: false,
      };
    }

    if (!session) return;
    sessionRef.current = session;
    setDrag(session);
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore: capture is best-effort (e.g. synthetic pointer events in tests).
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const cell = cellAt(event.clientX, event.clientY);
    let next: DragSession = session;

    if (session.kind === 'create') {
      const col = Math.min(session.startCell.col, cell.col);
      const row = Math.min(session.startCell.row, cell.row);
      const w = Math.abs(cell.col - session.startCell.col) + 1;
      const d = Math.abs(cell.row - session.startCell.row) + 1;
      const rect: Rect = { col, row, w, d };
      next = {
        ...session,
        current: rect,
        candidateValid: canPlaceRect(rect, grid, boxes),
        moved: w > 1 || d > 1,
      };
    } else if (session.kind === 'move' && session.origin && session.grabOffset) {
      const col = Math.min(
        grid.cols - session.origin.w,
        Math.max(0, cell.col - session.grabOffset.dc),
      );
      const row = Math.min(
        grid.rows - session.origin.d,
        Math.max(0, cell.row - session.grabOffset.dr),
      );
      const rect: Rect = { ...session.origin, col, row };
      next = {
        ...session,
        current: rect,
        candidateValid: canPlaceRect(rect, grid, boxes, session.boxId),
        moved:
          session.moved || col !== session.origin.col || row !== session.origin.row,
      };
    } else if (session.kind === 'resize' && session.origin && session.handle && session.boxId) {
      const origin = session.origin;
      let col = origin.col;
      let row = origin.row;
      let w = origin.w;
      let d = origin.d;
      if (session.handle === 'br' || session.handle === 'tr') w = cell.col - origin.col + 1;
      if (session.handle === 'bl' || session.handle === 'tl') {
        const right = origin.col + origin.w - 1;
        col = Math.min(cell.col, right);
        w = right - col + 1;
      }
      if (session.handle === 'br' || session.handle === 'bl') d = cell.row - origin.row + 1;
      if (session.handle === 'tr' || session.handle === 'tl') {
        const bottom = origin.row + origin.d - 1;
        row = Math.min(cell.row, bottom);
        d = bottom - row + 1;
      }
      const rect: Rect = { col, row, w, d };
      const valid = w >= 1 && d >= 1 && canPlaceRect(rect, grid, boxes, session.boxId);
      next = {
        ...session,
        current: rect,
        candidateValid: valid,
        moved:
          session.moved || w !== origin.w || d !== origin.d || col !== origin.col || row !== origin.row,
      };
    }

    sessionRef.current = next;
    setDrag(next);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    sessionRef.current = null;
    setDrag(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore.
    }
    if (cancelled) return;

    if (session.kind === 'create') {
      if (session.current && session.candidateValid) onCreateBox(session.current);
    } else if (session.kind === 'move' && session.boxId && session.current && session.origin) {
      const moved =
        session.current.col !== session.origin.col || session.current.row !== session.origin.row;
      if (session.moved && session.candidateValid && moved) {
        onMoveBox(session.boxId, session.current.col, session.current.row);
      }
    } else if (session.kind === 'resize' && session.boxId && session.current && session.origin) {
      const origin = session.origin;
      const current = session.current;
      const changed =
        current.col !== origin.col ||
        current.row !== origin.row ||
        current.w !== origin.w ||
        current.d !== origin.d;
      if (session.moved && session.candidateValid && changed) {
        onResizeBox(session.boxId, current);
      }
    }
  };

  const activeRect =
    drag && drag.kind !== 'create' && drag.current && drag.candidateValid ? drag.current : null;

  return (
    <main
      ref={canvasRef}
      className="canvas-dots relative flex min-w-0 flex-1 items-center justify-center overflow-hidden"
      data-testid="planner-canvas"
    >
      {hasSize ? (
        <div className="relative" style={{ width: placePxW, height: placePxH }} data-testid="place">
          <div className="absolute bottom-full left-0 mb-[9px] whitespace-nowrap text-[11.5px] text-muted-foreground">
            <b className="font-medium text-[#57534E]">Место</b> {fmtNum(placeMm.width)} ×{' '}
            {fmtNum(placeMm.depth)} мм · привязка {alignmentTitle(alignment.h, alignment.v)}
          </div>
          <div className="pointer-events-none absolute inset-0 rounded-[3px] border border-dashed border-[#A8A29E] bg-white/55" />
          <div
            ref={gridRef}
            data-testid="grid"
            data-cols={grid.cols}
            data-rows={grid.rows}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(event) => finishDrag(event, false)}
            onPointerCancel={(event) => finishDrag(event, true)}
            className="absolute touch-none select-none"
            style={{
              left: insets.left * pxPerMm,
              top: insets.top * pxPerMm,
              width: gridPxW,
              height: gridPxH,
              backgroundColor: '#FCFCFB',
              backgroundImage:
                'linear-gradient(to right, #E7E5E4 1px, transparent 1px), linear-gradient(to bottom, #E7E5E4 1px, transparent 1px)',
              backgroundSize: `${cellPx}px ${cellPx}px`,
              boxShadow: '0 0 0 1px #D6D3D1',
            }}
          >
            {boxes.map((box) => {
              const isSelected = selectedBoxId === box.id;
              const isDragged = drag !== null && drag.kind !== 'create' && drag.boxId === box.id;
              const rect: Rect =
                isDragged && activeRect
                  ? activeRect
                  : { col: box.col, row: box.row, w: box.w, d: box.d };
              const color = BOX_PALETTE[box.color % BOX_PALETTE.length];
              const boxW = rect.w * cellPx;
              const boxH = rect.d * cellPx;
              const showLabels = boxW >= 36 && boxH >= 28;
              const borderRadius = cellPx >= 32 ? 8 : 4;
              const showHandles = isSelected && !isDragged;
              return (
                <div
                  key={box.id}
                  data-box-id={box.id}
                  data-testid="box"
                  data-col={rect.col}
                  data-row={rect.row}
                  data-w={rect.w}
                  data-d={rect.d}
                  data-h={box.h}
                  data-selected={isSelected ? 'true' : undefined}
                  className="absolute select-none"
                  style={{
                    left: rect.col * cellPx,
                    top: rect.row * cellPx,
                    width: boxW,
                    height: boxH,
                    padding: 3,
                    zIndex: isSelected ? 20 : 10,
                    cursor: isDragged ? 'grabbing' : 'grab',
                    touchAction: 'none',
                  }}
                >
                  <div
                    className="relative flex h-full w-full flex-col items-center justify-center gap-px text-center leading-none"
                    style={{
                      backgroundColor: color.bg,
                      border: `1px solid ${color.border}`,
                      color: color.ink,
                      borderRadius,
                      boxShadow: isSelected ? '0 0 0 2px #0F766E' : undefined,
                    }}
                  >
                    {showLabels ? (
                      <>
                        <span className="text-[11.5px] font-semibold tracking-[-0.01em]">
                          {rect.w}×{rect.d}
                        </span>
                        <span className="font-mono text-[10.5px] font-medium opacity-75">
                          {box.h}u
                        </span>
                      </>
                    ) : null}
                    {showHandles
                      ? HANDLES.map((handle) => (
                          <span
                            key={handle}
                            data-handle={handle}
                            className={cn(
                              'absolute z-30 size-[9px] rounded-[2px] border-2 border-primary bg-white',
                              handle === 'tl' && '-left-[5px] -top-[5px] cursor-nwse-resize',
                              handle === 'tr' && '-right-[5px] -top-[5px] cursor-nesw-resize',
                              handle === 'bl' && '-bottom-[5px] -left-[5px] cursor-nesw-resize',
                              handle === 'br' && '-bottom-[5px] -right-[5px] cursor-nwse-resize',
                            )}
                          />
                        ))
                      : null}
                  </div>
                </div>
              );
            })}

            {drag && drag.kind === 'create' && drag.current ? (
              <div
                data-testid="create-preview"
                className="pointer-events-none absolute z-30"
                style={{
                  left: drag.current.col * cellPx,
                  top: drag.current.row * cellPx,
                  width: drag.current.w * cellPx,
                  height: drag.current.d * cellPx,
                  padding: 3,
                }}
              >
                <div
                  className="h-full w-full rounded-[8px] border-2 border-dashed"
                  style={{
                    borderColor: drag.candidateValid ? '#0F766E' : '#B91C1C',
                    backgroundColor: drag.candidateValid
                      ? 'rgba(15, 118, 110, 0.10)'
                      : 'rgba(185, 28, 28, 0.06)',
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 text-xs text-muted-foreground">
        <kbd className="rounded border border-input bg-card px-1.5 py-px text-[11px] text-[#57534E]">
          Протяжка
        </kbd>
        по свободным клеткам создаёт бокс
      </div>
    </main>
  );
}
