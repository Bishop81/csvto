import type { Cell, Table } from '../table.js';

export interface XmlEmitOptions {
  rootElement?: string;
  rowElement?: string;
  indent?: number;
}

const INVALID_START = /^[^A-Za-z_]/;
const INVALID_CHARS = /[^A-Za-z0-9._-]/g;

export function toXmlName(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(INVALID_CHARS, '_');
  if (cleaned === '') return fallback;
  return INVALID_START.test(cleaned) ? `_${cleaned}` : cleaned;
}

function escapeXml(value: Cell): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toXml(table: Table, options: XmlEmitOptions = {}): string {
  const root = toXmlName(options.rootElement ?? 'rows', 'rows');
  const rowEl = toXmlName(options.rowElement ?? 'row', 'row');
  const pad = ' '.repeat(options.indent ?? 2);
  const names = table.headers.map((header, index) => toXmlName(header, `column_${index + 1}`));

  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<${root}>`];
  for (const row of table.rows) {
    lines.push(`${pad}<${rowEl}>`);
    names.forEach((name, index) => {
      lines.push(`${pad}${pad}<${name}>${escapeXml(row[index] ?? null)}</${name}>`);
    });
    lines.push(`${pad}</${rowEl}>`);
  }
  lines.push(`</${root}>`);
  return lines.join('\n');
}
