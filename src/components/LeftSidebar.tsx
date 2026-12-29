import * as React from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DimensionInput } from '@/components/DimensionInput';
import { boxesCountLabel, fmtNum, pluralRu } from '@/domain/format';
import {
  ALIGNMENT_H_VALUES,
  ALIGNMENT_V_VALUES,
  alignmentAriaLabel,
  alignmentTitle,
} from '@/domain/grid';
import { cn } from '@/lib/utils';
import type { PlannerApi } from '@/state/usePlanner';

export function LeftSidebar({ planner }: { planner: PlannerApi }) {
  const { layout, grid, projects, activeProjectId } = planner;
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftName, setDraftName] = React.useState('');
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setEditingId(null);
  }, [activeProjectId]);

  const startRename = (id: string, name: string) => {
    setEditingId(id);
    setDraftName(name);
  };
  const commitRename = () => {
    if (editingId !== null) {
      const trimmed = draftName.trim();
      if (trimmed) planner.renameProject(editingId, trimmed);
    }
    setEditingId(null);
  };
  const cancelRename = () => setEditingId(null);

  const pendingDelete = pendingDeleteId
    ? projects.find((project) => project.id === pendingDeleteId) ?? null
    : null;

  return (
    <aside
      className="scrollbar-thin flex w-[272px] flex-none flex-col overflow-y-auto border-r border-border bg-background px-4 pb-3 pt-4"
      data-testid="left-sidebar"
    >
      <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
        Место
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <DimensionInput
          label="Ширина"
          value={layout.placeMm.width}
          onCommit={(value) => planner.setPlaceDimension('width', value)}
          testId="place-width"
        />
        <DimensionInput
          label="Глубина"
          value={layout.placeMm.depth}
          onCommit={(value) => planner.setPlaceDimension('depth', value)}
          testId="place-depth"
        />
      </div>

      <div className="mt-2.5 rounded-lg border border-border bg-card px-3 py-2.5" data-testid="grid-summary">
        <div className="flex items-baseline gap-1.5 font-mono text-sm font-semibold">
          <span>
            {grid.cols} × {grid.rows}
          </span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            {pluralRu(grid.rows, ['клетка', 'клетки', 'клеток'])}
          </span>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          Сетка {fmtNum(grid.gridWidthMm)} × {fmtNum(grid.gridDepthMm)} мм
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          Остаток {fmtNum(grid.leftoverWidthMm)} × {fmtNum(grid.leftoverDepthMm)} мм
        </div>
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <span className="text-xs text-[#57534E]">Привязка сетки</span>
        <span className="text-xs text-muted-foreground" data-testid="alignment-value">
          {alignmentTitle(layout.alignment.h, layout.alignment.v)}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-[repeat(3,26px)] grid-rows-[repeat(3,26px)] gap-1">
        {ALIGNMENT_V_VALUES.map((v) =>
          ALIGNMENT_H_VALUES.map((h) => {
            const active = layout.alignment.h === h && layout.alignment.v === v;
            return (
              <button
                key={`${h}-${v}`}
                type="button"
                aria-label={alignmentAriaLabel(h, v)}
                aria-pressed={active}
                title={alignmentTitle(h, v)}
                data-h={h}
                data-v={v}
                data-testid={`align-${h}-${v}`}
                onClick={() => planner.setAlignment({ h, v })}
                className={cn(
                  'flex size-[26px] items-center justify-center rounded-[5px] border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-primary bg-primary'
                    : 'border-input bg-card hover:bg-secondary',
                )}
              >
                <span
                  className={cn('block size-1.5 rounded-full', active ? 'bg-white' : 'bg-transparent')}
                />
              </button>
            );
          }),
        )}
      </div>

      <div className="my-4 h-px bg-border" />

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Проекты
        </h2>
        <button
          type="button"
          aria-label="Новый проект"
          title="Новый проект"
          data-testid="new-project"
          onClick={() => planner.createNewProject()}
          className="flex size-[22px] items-center justify-center rounded-[5px] border border-input bg-card text-[#57534E] outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Plus className="size-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-0.5">
        {projects.map((project) => {
          const isActive = project.id === activeProjectId;
          if (editingId === project.id) {
            return (
              <div key={project.id} className="flex items-center gap-1 rounded-md bg-[#F0EFEC] p-1">
                <Input
                  autoFocus
                  value={draftName}
                  maxLength={80}
                  aria-label="Название проекта"
                  data-testid="project-name-input"
                  onChange={(event) => setDraftName(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitRename();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      cancelRename();
                    }
                  }}
                  className="h-7 min-w-0 flex-1 text-[13px]"
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Сохранить название"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={commitRename}
                >
                  <Check className="size-3.5" />
                </Button>
              </div>
            );
          }
          return (
            <div
              key={project.id}
              className={cn('group relative rounded-md', isActive && 'bg-[#F0EFEC]')}
            >
              <button
                type="button"
                data-testid="project-item"
                aria-current={isActive ? 'true' : undefined}
                onClick={() => planner.openProject(project.id)}
                className="block w-full rounded-md py-2 pl-2.5 pr-14 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <span className="block truncate text-[13px] font-medium">{project.name}</span>
                <span className="mt-px block truncate text-[11.5px] text-muted-foreground">
                  {fmtNum(project.placeMm.width)} × {fmtNum(project.placeMm.depth)} мм ·{' '}
                  {boxesCountLabel(project.boxes.length)}
                </span>
              </button>
              <div
                className={cn(
                  'absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 focus-within:opacity-100',
                  isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                )}
              >
                <button
                  type="button"
                  aria-label={`Переименовать проект ${project.name}`}
                  title="Переименовать"
                  onClick={() => startRename(project.id, project.name)}
                  className="flex size-6 items-center justify-center rounded text-muted-foreground outline-none hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Pencil className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Удалить проект ${project.name}`}
                  title="Удалить проект"
                  onClick={() => setPendingDeleteId(project.id)}
                  className="flex size-6 items-center justify-center rounded text-muted-foreground outline-none hover:bg-card hover:text-[#9A3412] focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog.Root
        open={pendingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-black/20" />
          <AlertDialog.Popup
            className="fixed left-1/2 top-1/2 z-50 w-[360px] max-w-[calc(100vw-3rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-4 text-foreground shadow-lg outline-none"
            data-testid="delete-project-dialog"
          >
            <AlertDialog.Title className="text-sm font-semibold">Удалить проект?</AlertDialog.Title>
            <AlertDialog.Description className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Проект «{pendingDelete?.name ?? ''}» и его раскладка будут удалены из этого браузера.
              Действие нельзя отменить.
            </AlertDialog.Description>
            <div className="mt-4 flex justify-end gap-2">
              <AlertDialog.Close className={buttonVariants({ variant: 'outline' })}>
                Отмена
              </AlertDialog.Close>
              <AlertDialog.Close
                className={buttonVariants({ variant: 'destructive' })}
                onClick={() => {
                  if (pendingDeleteId !== null) planner.deleteProject(pendingDeleteId);
                  setPendingDeleteId(null);
                }}
              >
                Удалить
              </AlertDialog.Close>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </aside>
  );
}
