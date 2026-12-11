export type Cell = string | number | boolean | null | undefined;
export interface Table { columns: string[]; rows: Cell[][] }

const FORMULA_START = ['=', '+', '-', '@', '\t', '\r'];

/** RFC 4180 CSV. Text cells starting with = + - @ get a leading ' so spreadsheets don't run them. */
export function toCsv({ columns, rows }: Table): string {
  const esc = (c: Cell) => {
    if (c == null) return '';
    let s = String(c);
    if (typeof c === 'string' && FORMULA_START.includes(s.charAt(0))) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.split('"').join('""')}"` : s;
  };
  return [columns, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

/** Parallel series (e.g. {date: [...], EW: [...]}) as a table. */
export function seriesTable(series: Record<string, Cell[]>): Table {
  const columns = Object.keys(series);
  const n = Math.max(0, ...columns.map((c) => series[c].length));
  return { columns, rows: Array.from({ length: n }, (_, i) => columns.map((c) => series[c][i])) };
}
