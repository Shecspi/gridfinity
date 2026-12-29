import { fmtNum } from '@/domain/format';
import type { GridInfo, PlaceMm } from '@/domain/types';

interface StatusBarProps {
  grid: GridInfo;
  placeMm: PlaceMm;
  boxesCount: number;
  freeCells: number;
}

export function StatusBar({ grid, placeMm, boxesCount, freeCells }: StatusBarProps) {
  return (
    <footer
      className="flex h-7 flex-none items-center gap-2 border-t border-border bg-background px-3.5 text-xs text-muted-foreground"
      data-testid="statusbar"
    >
      <span>
        Сетка <b className="font-medium text-[#57534E]">{grid.cols} × {grid.rows}</b>
      </span>
      <Dot />
      <span className="font-mono text-[11.5px]">
        {fmtNum(grid.gridWidthMm)} × {fmtNum(grid.gridDepthMm)} мм
      </span>
      <Dot />
      <span>
        Место <span className="font-mono text-[11.5px]">{fmtNum(placeMm.width)} × {fmtNum(placeMm.depth)} мм</span>
      </span>
      <div className="ml-auto flex items-center gap-2">
        <span>
          Боксов: <b className="font-medium text-[#57534E]">{boxesCount}</b>
        </span>
        <Dot />
        <span>
          Свободно клеток: <b className="font-medium text-[#57534E]">{freeCells}</b>
        </span>
      </div>
    </footer>
  );
}

function Dot() {
  return <span className="size-[3px] rounded-full bg-[#A8A29E]" aria-hidden="true" />;
}
