export type Cell = string | number | boolean | null;

export interface TableMeta {
  rowCount: number;
  columnCount: number;
  truncated: boolean;
  warnings: string[];
}

export interface Table {
  headers: string[];
  rows: Cell[][];
  meta: TableMeta;
}

export function createTable(headers: string[], rows: Cell[][], warnings: string[] = []): Table {
  const columnCount = Math.max(headers.length, ...rows.map((r) => r.length), 0);
  return {
    headers,
    rows,
    meta: { rowCount: rows.length, columnCount, truncated: false, warnings },
  };
}

export function normaliseHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw, index) => {
    const base = raw.trim() === '' ? `column_${index + 1}` : raw.trim();
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

export function toObjects(table: Table): Record<string, Cell>[] {
  return table.rows.map((row) => {
    const record: Record<string, Cell> = {};
    table.headers.forEach((header, index) => {
      record[header] = row[index] ?? null;
    });
    return record;
  });
}
