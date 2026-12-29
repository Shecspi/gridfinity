import * as React from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NumberStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export function NumberStepper({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
  disabled = false,
  className,
  testId,
}: NumberStepperProps) {
  const id = React.useId();
  const [draft, setDraft] = React.useState<number | null>(value);
  const [focused, setFocused] = React.useState(false);

  React.useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  const handleValueChange = (next: number | null) => {
    setDraft(next);
    if (next === null || !Number.isFinite(next)) return;
    if (step === 1) {
      const rounded = Math.round(next);
      if (rounded === next && rounded >= min && rounded <= max && rounded !== value) {
        onChange(rounded);
      }
    } else if (next >= min && next <= max && next !== value) {
      onChange(next);
    }
  };

  const handleCommitted = (next: number | null) => {
    if (next === null || !Number.isFinite(next)) {
      setDraft(value);
      return;
    }
    const rounded = step === 1 ? Math.round(next) : Math.round(next / step) * step;
    const clamped = Math.min(max, Math.max(min, rounded));
    setDraft(clamped);
    if (clamped !== value) onChange(clamped);
  };

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-xs text-[#57534E]">
        {label}
      </label>
      <NumberField.Root
        id={id}
        value={draft}
        onValueChange={handleValueChange}
        onValueCommitted={handleCommitted}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        allowWheelScrub={false}
        className="block"
      >
        <NumberField.Group className="flex h-8 items-stretch overflow-hidden rounded-md border border-input bg-card focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <NumberField.Decrement
            aria-label={`Уменьшить: ${label}`}
            className="flex w-7 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            <Minus className="size-3.5" />
          </NumberField.Decrement>
          <NumberField.Input
            data-testid={testId}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="w-0 min-w-0 flex-1 border-x border-border bg-transparent text-center font-mono text-[13px] font-semibold tabular-nums outline-none"
          />
          {suffix ? (
            <span className="pointer-events-none flex items-center pr-0.5 text-[11px] text-muted-foreground">
              {suffix}
            </span>
          ) : null}
          <NumberField.Increment
            aria-label={`Увеличить: ${label}`}
            className="flex w-7 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            <Plus className="size-3.5" />
          </NumberField.Increment>
        </NumberField.Group>
      </NumberField.Root>
    </div>
  );
}
