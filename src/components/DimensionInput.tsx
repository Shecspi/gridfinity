import * as React from 'react';
import { formatInputNumber } from '@/domain/format';
import { parsePlaceInput, type PlaceParseResult } from '@/domain/grid';
import { cn } from '@/lib/utils';

interface DimensionInputProps {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  parse?: (raw: string) => PlaceParseResult;
  testId?: string;
}

export function DimensionInput({
  label,
  value,
  onCommit,
  parse = parsePlaceInput,
  testId,
}: DimensionInputProps) {
  const inputId = React.useId();
  const errorId = `${inputId}-error`;
  const [text, setText] = React.useState(() => formatInputNumber(value));
  const [error, setError] = React.useState<string | null>(null);
  const [showError, setShowError] = React.useState(false);
  const lastValueRef = React.useRef(value);

  React.useEffect(() => {
    if (value !== lastValueRef.current) {
      lastValueRef.current = value;
      setText(formatInputNumber(value));
      setError(null);
      setShowError(false);
    }
  }, [value]);

  const handleChange = (raw: string) => {
    setText(raw);
    const parsed = parse(raw);
    if (parsed.ok) {
      setError(null);
      setShowError(false);
      lastValueRef.current = parsed.value;
      if (parsed.value !== value) onCommit(parsed.value);
    } else {
      setError(parsed.error);
    }
  };

  const handleBlur = () => {
    const parsed = parse(text);
    if (!parsed.ok) {
      setError(parsed.error);
      setShowError(true);
      return;
    }
    setError(null);
    setShowError(false);
    const formatted = formatInputNumber(parsed.value);
    if (text !== formatted) setText(formatted);
  };

  const invalid = showError && error !== null;

  return (
    <div className="min-w-0">
      <label htmlFor={inputId} className="mb-1.5 block text-xs text-[#57534E]">
        {label}
      </label>
      <div
        className={cn(
          'flex h-8 items-center rounded-md border border-input bg-card px-2.5 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30',
          invalid && 'border-destructive focus-within:border-destructive focus-within:ring-destructive/20',
        )}
      >
        <input
          id={inputId}
          data-testid={testId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={handleBlur}
          onFocus={(event) => event.currentTarget.select()}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className="min-w-0 flex-1 bg-transparent font-mono text-[13px] font-medium tabular-nums outline-none"
        />
        <span className="pl-1 text-[11.5px] text-muted-foreground">мм</span>
      </div>
      {invalid ? (
        <p id={errorId} role="alert" className="mt-1 text-[11px] leading-tight text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
