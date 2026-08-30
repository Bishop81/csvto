import * as XLSX from 'xlsx';
import type { Table } from '../table.js';

export interface XlsxEmitOptions {
  sheetName?: string;
}

export function toXlsx(table: Table, options: XlsxEmitOptions = {}): Uint8Array {
  const sheetName = (options.sheetName ?? 'Sheet1').slice(0, 31);
  const sheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  const buffer = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(buffer);
}
