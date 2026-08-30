import type { Cell, Table } from '../table.js';

export interface CsvEmitOptions {
  delimiter?: string;
  newline?: string;
  includeHeader?: boolean;
}

function quote(value: Cell, delimiter: string): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  const needsQuotes =
    str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r');
  return needsQuotes ? `"${str.replace(/"/g, '""')}"` : str;
}

export function toCsv(table: Table, options: CsvEmitOptions = {}): string {
  const { delimiter = ',', newline = '\n', includeHeader = true } = options;
  const lines: string[] = [];
  if (includeHeader && table.headers.length > 0) {
    lines.push(table.headers.map((h) => quote(h, delimiter)).join(delimiter));
  }
  for (const row of table.rows) {
    lines.push(row.map((cell) => quote(cell, delimiter)).join(delimiter));
  }
  return lines.join(newline);
}
