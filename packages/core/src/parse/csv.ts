import Papa from 'papaparse';
import { createTable, normaliseHeaders, type Cell, type Table } from '../table.js';

export interface CsvParseOptions {
  hasHeader?: boolean;
  delimiter?: string;
  inferTypes?: boolean;
  maxRows?: number;
}

export function parseCsv(input: string, options: CsvParseOptions = {}): Table {
  const { hasHeader = true, delimiter, inferTypes = true, maxRows } = options;

  if (input.trim() === '') {
    return createTable([], [], ['Input was empty.']);
  }

  const result = Papa.parse<string[]>(input, {
    delimiter: delimiter ?? '',
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });

  const warnings = result.errors
    .filter((error) => error.type !== 'FieldMismatch')
    .map((error) => `Row ${(error.row ?? 0) + 1}: ${error.message}`);

  const records = result.data.filter((row) => Array.isArray(row));
  if (records.length === 0) {
    return createTable([], [], [...warnings, 'No rows could be read from the input.']);
  }

  const columnCount = Math.max(...records.map((row) => row.length));
  const headers = hasHeader
    ? normaliseHeaders(padRow(records[0]!, columnCount).map(String))
    : defaultHeaders(columnCount);

  let body = hasHeader ? records.slice(1) : records;

  let truncated = false;
  if (maxRows !== undefined && body.length > maxRows) {
    body = body.slice(0, maxRows);
    truncated = true;
  }

  const raw = body.map((row) => padRow(row, columnCount));
  const columnTypes = inferTypes
    ? Array.from({ length: columnCount }, (_, index) => inferColumnType(raw, index))
    : Array.from({ length: columnCount }, () => 'text' as ColumnType);

  const rows = raw.map((row) => row.map((value, index) => castCell(value, columnTypes[index]!)));

  const table = createTable(headers, rows, warnings);
  table.meta.truncated = truncated;
  return table;
}

function defaultHeaders(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `column_${index + 1}`);
}

function padRow(row: string[], length: number): string[] {
  return Array.from({ length }, (_, index) => row[index] ?? '');
}

type ColumnType = 'text' | 'number' | 'boolean';

function inferColumnType(rows: string[][], index: number): ColumnType {
  const values = rows
    .map((row) => (row[index] ?? '').trim())
    .filter((value) => value !== '');

  if (values.length === 0) return 'text';
  if (values.every(isBooleanLiteral)) return 'boolean';
  if (values.every(isLosslessNumber)) return 'number';
  return 'text';
}

function castCell(value: string, type: ColumnType): Cell {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (type === 'boolean') return trimmed === 'true';
  if (type === 'number') return Number(trimmed);
  return value;
}

function isBooleanLiteral(value: string): boolean {
  return value === 'true' || value === 'false';
}

function isLosslessNumber(value: string): boolean {
  if (!/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(value)) return false;
  const asNumber = Number(value);
  return Number.isFinite(asNumber) && String(asNumber) === value;
}
