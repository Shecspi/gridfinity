import { Check, Scissors, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DimensionInput } from '@/components/DimensionInput';
import { fmtNum, pluralRu } from '@/domain/format';
import { parseBedInput } from '@/domain/grid';
import { boxFitsBed, pieceFitsBed } from '@/domain/split';
import type { PlannerApi } from '@/state/usePlanner';

export function BaseplatePanel({ planner }: { planner: PlannerApi }) {
  const { layout, pieces, clipsCount } = planner;
  const bed = layout.printerBedMm;
  const unfitPieces = pieces.filter((piece) => !pieceFitsBed(piece, bed));
  const oversizedBoxes = layout.boxes.filter((box) => !boxFitsBed(box, bed)).length;
  const partsWord = (n: number) => pluralRu(n, ['часть', 'части', 'частей']);

  return (
    <>
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Основание
        </h2>
        <span className="text-[11.5px] text-[#A8A29E]">тонкое · 5 мм</span>
      </div>

      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
        Стол принтера
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <DimensionInput
          label="Ширина"
          value={bed.width}
          parse={parseBedInput}
          onCommit={(value) => planner.setPrinterBedDim('width', value)}
          testId="bed-width"
        />
        <DimensionInput
          label="Глубина"
          value={bed.height}
          parse={parseBedInput}
          onCommit={(value) => planner.setPrinterBedDim('height', value)}
          testId="bed-depth"
        />
      </div>
      <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
        Части и боксы больше стола подсвечиваются, но выгрузка не блокируется. Поворот на 90°
        учитывается.
      </p>

      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px]">
        <input
          type="checkbox"
          checked={layout.connectable}
          onChange={(event) => planner.setConnectable(event.target.checked)}
          className="mt-0.5 size-4 flex-none accent-[#0F766E]"
          data-testid="connectable-checkbox"
        />
        <span>
          <span className="block font-medium">Соединяемые части</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
            Отверстия под клипсы на каждом крае; клипсы вдавливаются сверху.
          </span>
        </span>
      </label>

      <Button
        variant="outline"
        className="mt-4 w-full"
        onClick={planner.autoSplitForBed}
        data-testid="auto-split"
      >
        <Scissors className="size-3.5" />
        Разрезать под стол
      </Button>

      <div className="mt-3 rounded-lg border border-border bg-card px-3 py-2.5" data-testid="baseplate-stats">
        <div className="font-mono text-sm font-semibold">
          {pieces.length} {partsWord(pieces.length)}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {layout.connectable
            ? clipsCount > 0
              ? `Клипсов: ${clipsCount} · по одному на клетку стыка`
              : 'Клипсов: 0 · стыков нет'
            : 'Клипсы отключены'}
        </div>
        {unfitPieces.length > 0 ? (
          <div
            className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#9A3412]"
            data-testid="pieces-bed-warning"
          >
            <TriangleAlert className="mt-0.5 size-3.5 flex-none" />
            Не влезает в стол: {unfitPieces.length} {partsWord(unfitPieces.length)}
          </div>
        ) : null}
        {oversizedBoxes > 0 ? (
          <div
            className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#9A3412]"
            data-testid="boxes-bed-warning"
          >
            <TriangleAlert className="mt-0.5 size-3.5 flex-none" />
            Боксов больше стола: {oversizedBoxes}
          </div>
        ) : null}
      </div>

      <h3 className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
        Части
      </h3>
      <ul className="flex flex-col gap-1" data-testid="parts-list">
        {pieces.map((piece) => {
          const fits = pieceFitsBed(piece, bed);
          const title =
            pieces.length === 1
              ? `Целое · ${piece.cols}×${piece.rows}`
              : `r${piece.rowIndex}c${piece.colIndex} · ${piece.cols}×${piece.rows}`;
          return (
            <li
              key={`${piece.rowIndex}-${piece.colIndex}`}
              data-testid="part-item"
              data-fit={fits ? 'true' : 'false'}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
            >
              <span className="min-w-0">
                <span className="font-medium">{title}</span>
                <span className="mt-px block font-mono text-[11px] text-muted-foreground">
                  {fmtNum(piece.widthMm)} × {fmtNum(piece.heightMm)} мм
                </span>
              </span>
              {fits ? (
                <Check className="size-3.5 flex-none text-primary" aria-label="Влезает в стол" />
              ) : (
                <span className="flex flex-none items-center gap-1 text-[11px] font-medium text-[#B45309]">
                  <TriangleAlert className="size-3.5" />
                  не влезает
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
