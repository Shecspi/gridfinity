import { useEffect, useState } from 'react';
import { LeftSidebar } from '@/components/LeftSidebar';
import { PlannerCanvas } from '@/components/PlannerCanvas';
import { RightPanel } from '@/components/RightPanel';
import { StatusBar } from '@/components/StatusBar';
import { Toasts } from '@/components/Toasts';
import { TopBar } from '@/components/TopBar';
import { buildExportPlan } from '@/domain/export';
import type { PlannerMode } from '@/domain/types';
import { requestExport } from '@/geometry/geometryClient';
import { downloadBytes } from '@/lib/download';
import { usePlanner } from '@/state/usePlanner';

export default function App() {
  const planner = usePlanner();
  const [mode, setMode] = useState<PlannerMode>('layout');
  const [exporting, setExporting] = useState(false);

  const handleExport = async (): Promise<void> => {
    const plan = buildExportPlan(
      planner.activeProject.boxes,
      planner.grid,
      planner.layout,
      planner.layout.connectable,
    );
    if (plan.files.length === 0) return;
    setExporting(true);
    try {
      const response = await requestExport(plan);
      downloadBytes(response.filename, response.bytes, response.mime);
    } catch (error) {
      planner.pushToast(
        'Не удалось скачать STL',
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) planner.redo();
        else planner.undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        planner.redo();
        return;
      }
      if (
        mode === 'layout' &&
        (event.key === 'Delete' || event.key === 'Backspace') &&
        planner.selectedBoxId
      ) {
        event.preventDefault();
        planner.removeBox(planner.selectedBoxId);
        return;
      }
      if (event.key === 'Escape') {
        planner.selectBox(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const { layout, grid } = planner;

  return (
    <div className="h-full overflow-auto bg-background">
      <div className="flex h-full min-h-[560px] min-w-[1120px] flex-col overflow-hidden bg-background">
        <TopBar
          planner={planner}
          exporting={exporting}
          onExport={() => void handleExport()}
          mode={mode}
          onModeChange={setMode}
        />
        <div className="flex min-h-0 flex-1">
          <LeftSidebar planner={planner} />
          <PlannerCanvas
            mode={mode}
            grid={grid}
            placeMm={layout.placeMm}
            alignment={layout.alignment}
            boxes={layout.boxes}
            selectedBoxId={planner.selectedBoxId}
            printerBedMm={layout.printerBedMm}
            columnCuts={layout.columnCuts}
            rowCuts={layout.rowCuts}
            pieces={planner.pieces}
            onSelectBox={planner.selectBox}
            onCreateBox={planner.createBox}
            onMoveBox={planner.moveBox}
            onResizeBox={planner.resizeBox}
            onToggleColumnCut={planner.toggleColumnCut}
            onToggleRowCut={planner.toggleRowCut}
          />
          <RightPanel planner={planner} mode={mode} />
        </div>
        <StatusBar
          grid={grid}
          placeMm={layout.placeMm}
          boxesCount={layout.boxes.length}
          freeCells={planner.freeCells}
        />
        <Toasts toasts={planner.toasts} onDismiss={planner.dismissToast} />
      </div>
    </div>
  );
}
