import { Box } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NumberStepper } from '@/components/NumberStepper';
import { Preview3D } from '@/components/Preview3D';
import {
  HEIGHT_UNIT_MM,
  MAX_HEIGHT_UNITS,
  MIN_HEIGHT_UNITS,
} from '@/domain/constants';
import { fmtNum, pluralRu } from '@/domain/format';
import { maxDepthFor, maxWidthFor } from '@/domain/layout';
import { binFootprintMm } from '@/geometry/binGeometry';
import type { PlannerApi } from '@/state/usePlanner';

export function RightPanel({ planner }: { planner: PlannerApi }) {
  const { selectedBox: box, grid, activeProject, selectedBoxNumber } = planner;

  return (
    <aside
      className="scrollbar-thin flex w-[328px] flex-none flex-col overflow-y-auto border-l border-border bg-background p-4"
      data-testid="right-panel"
    >
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Выбранный бокс
        </h2>
        {box && selectedBoxNumber !== null ? (
          <span className="font-mono text-[11.5px] text-[#A8A29E]">№ {selectedBoxNumber}</span>
        ) : null}
      </div>

      {box ? (
        <>
          <Preview3D dims={{ w: box.w, d: box.d, h: box.h }} />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <NumberStepper
              label="Ширина"
              value={box.w}
              min={1}
              max={maxWidthFor(box, grid, activeProject.boxes)}
              onChange={(value) => planner.setBoxWidth(box.id, value)}
              testId="box-width"
            />
            <NumberStepper
              label="Глубина"
              value={box.d}
              min={1}
              max={maxDepthFor(box, grid, activeProject.boxes)}
              onChange={(value) => planner.setBoxDepth(box.id, value)}
              testId="box-depth"
            />
            <NumberStepper
              label="Высота"
              value={box.h}
              min={MIN_HEIGHT_UNITS}
              max={MAX_HEIGHT_UNITS}
              suffix="u"
              onChange={(value) => planner.setBoxHeight(box.id, value)}
              testId="box-height"
            />
          </div>
          <BoxInfo
            w={box.w}
            d={box.d}
            h={box.h}
          />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => planner.duplicate(box.id)}>
              Дублировать
            </Button>
            <Button variant="destructive" onClick={() => planner.removeBox(box.id)}>
              Удалить
            </Button>
          </div>
        </>
      ) : (
        <div
          className="flex h-[318px] flex-col items-center justify-center gap-3 rounded-[10px] border border-dashed border-input bg-card/60 px-8 text-center"
          data-testid="no-selection"
        >
          <Box className="size-7 text-[#C4BEB6]" strokeWidth={1.5} />
          <div>
            <p className="text-[13px] font-medium text-[#57534E]">Бокс не выбран</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Выберите бокс на плане или протяните по свободным клеткам, чтобы создать новый.
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}

function BoxInfo({ w, d, h }: { w: number; d: number; h: number }) {
  const footprint = binFootprintMm({ w, d });
  return (
    <div className="mt-3 text-xs leading-relaxed text-muted-foreground">
      <p>
        <b className="font-medium text-[#57534E]">
          {w} × {d} {pluralRu(d, ['клетка', 'клетки', 'клеток'])}
        </b>{' '}
        · {fmtNum(footprint.widthMm)} × {fmtNum(footprint.depthMm)} мм
      </p>
      <p>
        <b className="font-medium text-[#57534E]">{h}u</b> = {fmtNum(h * HEIGHT_UNIT_MM)} мм до
        верха стенки, бортик стопки сверху
      </p>
    </div>
  );
}
