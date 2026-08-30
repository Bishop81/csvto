import type { Cell, Table } from './table.js';

export type SortDirection = 'asc' | 'desc';

export interface ViewQuery {
  filter?: string;
  sortColumn?: number;
  sortDirection?: SortDirection;
  offset?: number;
  limit?: number;
}

export interface ViewResult {
  rows: Cell[][];
  matched: number;
  total: number;
  offset: number;
  limit: number;
}

export type ColumnType = 'text' | 'number' | 'boolean' | 'empty';

export function columnTypes(table: Table): ColumnType[] {
  return table.headers.map((_, index) => {
    const values = table.rows.map((row) => row[index]).filter((v) => v !== null && v !== undefined);
    if (values.length === 0) return 'empty';
    if (values.every((v) => typeof v === 'number')) return 'number';
    if (values.every((v) => typeof v === 'boolean')) return 'boolean';
    return 'text';
  });
}

function matches(row: Cell[], needle: string): boolean {
  for (const cell of row) {
    if (cell === null || cell === undefined) continue;
    if (String(cell).toLowerCase().includes(needle)) return true;
  }
  return false;
}

function isEmpty(value: Cell): boolean {
  return value === null || value === undefined || value === '';
}

function compare(a: Cell, b: Cell): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);

  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function queryTable(table: Table, query: ViewQuery = {}): ViewResult {
  const { filter, sortColumn, sortDirection = 'asc', offset = 0, limit = 100 } = query;

  let rows = table.rows;

  const needle = filter?.trim().toLowerCase();
  if (needle) rows = rows.filter((row) => matches(row, needle));
  const matched = rows.length;

  if (sortColumn !== undefined && sortColumn >= 0) {
    const factor = sortDirection === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => {
      const left = a[sortColumn] ?? null;
      const right = b[sortColumn] ?? null;
      const leftEmpty = isEmpty(left);
      const rightEmpty = isEmpty(right);
      if (leftEmpty && rightEmpty) return 0;
      if (leftEmpty) return 1;
      if (rightEmpty) return -1;
      return factor * compare(left, right);
    });
  }

  return {
    rows: rows.slice(offset, offset + limit),
    matched,
    total: table.rows.length,
    offset,
    limit,
  };
}
