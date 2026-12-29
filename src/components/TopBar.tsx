import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown, Download, Loader2, Plus, Redo2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlannerMode } from '@/domain/types';
import type { PlannerApi } from '@/state/usePlanner';

interface TopBarProps {
  planner: PlannerApi;
  exporting: boolean;
  onExport: () => void;
  mode: PlannerMode;
  onModeChange: (mode: PlannerMode) => void;
}

function Logo() {
  return (
    <svg className="size-[18px]" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="7" height="7" rx="1.5" fill="#0F766E" />
      <rect x="10" y="1" width="7" height="7" rx="1.5" fill="#1C1917" />
      <rect x="1" y="10" width="7" height="7" rx="1.5" fill="#1C1917" />
      <rect x="10" y="10" width="7" height="7" rx="1.5" fill="#1C1917" />
    </svg>
  );
}

export function TopBar({ planner, exporting, onExport, mode, onModeChange }: TopBarProps) {
  const { activeProject, projects, canUndo, canRedo } = planner;

  const steps: Array<{ id: PlannerMode; label: string }> = [
    { id: 'layout', label: '1. Раскладка' },
    { id: 'baseplate', label: '2. Основание' },
  ];

  return (
    <header className="flex h-12 flex-none items-center gap-2.5 border-b border-border bg-background px-3.5">
      <div className="flex items-center gap-2 text-[13.5px] font-semibold tracking-[-0.01em]">
        <Logo />
        <span>Gridfinity Planner</span>
      </div>
      <span className="mx-1 h-5 w-px bg-border" />

      <Menu.Root>
        <Menu.Trigger
          data-testid="project-menu-trigger"
          className="inline-flex h-[30px] max-w-[280px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[13px] font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 data-popup-open:bg-secondary"
        >
          <span className="font-normal text-muted-foreground">Проект</span>
          <span className="truncate">{activeProject.name}</span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className="z-50 outline-none" sideOffset={6} align="start">
            <Menu.Popup className="max-h-[320px] min-w-[240px] max-w-[320px] origin-[var(--transform-origin)] overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[transform,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
              {projects.map((item) => (
                <Menu.Item
                  key={item.id}
                  onClick={() => planner.openProject(item.id)}
                  className="flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none select-none data-highlighted:bg-secondary"
                >
                  <span className="flex size-3.5 flex-none items-center justify-center">
                    {item.id === activeProject.id ? <Check className="size-3.5 text-primary" /> : null}
                  </span>
                  <span className="truncate">{item.name}</span>
                </Menu.Item>
              ))}
              <Menu.Separator className="my-1 h-px bg-border" />
              <Menu.Item
                onClick={() => planner.createNewProject()}
                className="flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none select-none data-highlighted:bg-secondary"
              >
                <span className="flex size-3.5 flex-none items-center justify-center">
                  <Plus className="size-3.5 text-muted-foreground" />
                </span>
                Новый проект
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <div
        className="ml-2 flex items-center rounded-md border border-border bg-card p-0.5"
        role="tablist"
        aria-label="Шаги планировщика"
      >
        {steps.map((step) => {
          const active = mode === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`mode-${step.id}`}
              onClick={() => onModeChange(step.id)}
              className={
                active
                  ? 'h-6 rounded bg-secondary px-2.5 text-[12.5px] font-medium text-foreground'
                  : 'h-6 rounded px-2.5 text-[12.5px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
              }
            >
              {step.label}
            </button>
          );
        })}
      </div>

      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-[#57534E]"
          onClick={planner.undo}
          disabled={!canUndo}
          aria-label="Отменить"
          title="Отменить (Ctrl+Z)"
          data-testid="undo-button"
        >
          <Undo2 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-[#57534E]"
          onClick={planner.redo}
          disabled={!canRedo}
          aria-label="Повторить"
          title="Повторить (Ctrl+Shift+Z)"
          data-testid="redo-button"
        >
          <Redo2 className="size-4" />
        </Button>
        <span className="mx-1.5 h-5 w-px bg-border" />
        <Button onClick={onExport} disabled={exporting} data-testid="download-button">
          {exporting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {exporting ? 'Готовим STL…' : 'Скачать STL'}
        </Button>
      </div>
    </header>
  );
}
