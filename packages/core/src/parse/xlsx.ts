import * as XLSX from 'xlsx';
import { createTable, normaliseHeaders, type Cell, type Table } from '../table.js';

export interface XlsxParseOptions {
  sheet?: string;
  hasHeader?: boolean;
  maxRows?: number;
}

export function listSheets(data: Uint8Array): string[] {
  return XLSX.read(data, { type: 'array' }).SheetNames;
}

export function parseXlsx(data: Uint8Array, options: XlsxParseOptions = {}): Table {
  const { hasHeader = true, maxRows } = options;
  const book = XLSX.read(data, { type: 'array' });

  const sheetName = options.sheet ?? book.SheetNames[0];
  if (!sheetName) return createTable([], [], ['That workbook has no sheets.']);

  const sheet = book.Sheets[sheetName];
  if (!sheet) {
    return createTable([], [], [
      `Sheet "${sheetName}" not found. Available: ${book.SheetNames.join(', ')}`,
    ]);
  }

  const grid = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });

  if (grid.length === 0) return createTable([], [], [`Sheet "${sheetName}" is empty.`]);

  const warnings =
    book.SheetNames.length > 1
      ? [`Converted sheet "${sheetName}" of ${book.SheetNames.length}: ${book.SheetNames.join(', ')}.`]
      : [];

  const columnCount = Math.max(...grid.map((row) => row.length));
  const headers = hasHeader
    ? normaliseHeaders(pad(grid[0]!, columnCount).map((v) => (v === null ? '' : String(v))))
    : Array.from({ length: columnCount }, (_, i) => `column_${i + 1}`);

  let body = hasHeader ? grid.slice(1) : grid;
  let truncated = false;
  if (maxRows !== undefined && body.length > maxRows) {
    body = body.slice(0, maxRows);
    truncated = true;
  }

  const table = createTable(headers, body.map((row) => pad(row, columnCount)), warnings);
  table.meta.truncated = truncated;
  return table;
}

function pad(row: Cell[], length: number): Cell[] {
  return Array.from({ length }, (_, i) => row[i] ?? null);
}
