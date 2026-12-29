const numberFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

export function fmtNum(value: number): string {
  return numberFormatter.format(value).replace(/\u00A0/g, ' ');
}

export function fmtMm(value: number): string {
  return `${fmtNum(value)} мм`;
}

/** Format a number for an input: decimal comma, no trailing zeros. */
export function formatInputNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

export function pluralRu(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(n);
  const n10 = abs % 10;
  const n100 = abs % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}

export function cellsLabel(cols: number, rows: number): string {
  return `${cols} × ${rows} ${pluralRu(rows, ['клетка', 'клетки', 'клеток'])}`;
}

export function boxesCountLabel(n: number): string {
  return `${n} ${pluralRu(n, ['бокс', 'бокса', 'боксов'])}`;
}

export function freeCellsLabel(n: number): string {
  return `${n} ${pluralRu(n, ['клетка', 'клетки', 'клеток'])}`;
}
