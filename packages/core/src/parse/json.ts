import { createTable, normaliseHeaders, type Cell, type Table } from '../table.js';

export interface JsonParseOptions {
  maxRows?: number;
}

function flatten(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return JSON.stringify(value);
}

function findRecords(parsed: unknown): { records: unknown[]; warnings: string[] } {
  if (Array.isArray(parsed)) return { records: parsed, warnings: [] };

  if (parsed && typeof parsed === 'object') {
    const entries = Object.entries(parsed as Record<string, unknown>);
    const arrayEntry = entries.find(([, value]) => Array.isArray(value));
    if (arrayEntry) {
      return {
        records: arrayEntry[1] as unknown[],
        warnings: [`Used the array found at "${arrayEntry[0]}".`],
      };
    }
    return { records: [parsed], warnings: ['Input was a single object, converted to one row.'] };
  }

  return { records: [], warnings: ['JSON did not contain an array of records.'] };
}

export function parseJson(input: string, options: JsonParseOptions = {}): Table {
  if (input.trim() === '') return createTable([], [], ['Input was empty.']);

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (error) {
    return createTable([], [], [
      `That is not valid JSON: ${error instanceof Error ? error.message : 'parse failed'}`,
    ]);
  }

  const { records, warnings } = findRecords(parsed);
  if (records.length === 0) {
    return createTable([], [], [...warnings, 'No records found.']);
  }

  let rows = records;
  let truncated = false;
  if (options.maxRows !== undefined && rows.length > options.maxRows) {
    rows = rows.slice(0, options.maxRows);
    truncated = true;
  }

  const scalarRows = rows.filter((r) => r === null || typeof r !== 'object');
  if (scalarRows.length === rows.length) {
    const table = createTable(['value'], rows.map((r) => [flatten(r)]), warnings);
    table.meta.truncated = truncated;
    return table;
  }

  const keys: string[] = [];
  for (const record of rows) {
    if (record && typeof record === 'object' && !Array.isArray(record)) {
      for (const key of Object.keys(record)) {
        if (!keys.includes(key)) keys.push(key);
      }
    }
  }

  const headers = normaliseHeaders(keys);
  const body = rows.map((record) => {
    if (Array.isArray(record)) return keys.map((_, i) => flatten(record[i]));
    if (record && typeof record === 'object') {
      return keys.map((key) => flatten((record as Record<string, unknown>)[key]));
    }
    return keys.map((_, i) => (i === 0 ? flatten(record) : null));
  });

  const table = createTable(headers, body, warnings);
  table.meta.truncated = truncated;
  return table;
}
