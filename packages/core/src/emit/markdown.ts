import type { Cell, Table } from '../table.js';

export interface MarkdownEmitOptions {
  align?: 'left' | 'center' | 'right';
}

function cell(value: Cell): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
}

export function toMarkdown(table: Table, options: MarkdownEmitOptions = {}): string {
  const headers = table.headers.length > 0
    ? table.headers
    : Array.from({ length: table.meta.columnCount }, (_, i) => `column_${i + 1}`);

  const body = table.rows.map((row) => headers.map((_, i) => cell(row[i] ?? null)));
  const widths = headers.map((header, i) =>
    Math.max(cell(header).length, ...body.map((row) => row[i]!.length), 3),
  );

  const divider = { left: ':--', center: ':-:', right: '--:' }[options.align ?? 'left'];
  const pad = (value: string, width: number) => value.padEnd(width);

  const lines = [
    `| ${headers.map((h, i) => pad(cell(h), widths[i]!)).join(' | ')} |`,
    `| ${widths.map((w) => divider + '-'.repeat(Math.max(0, w - 3))).join(' | ')} |`,
    ...body.map((row) => `| ${row.map((v, i) => pad(v, widths[i]!)).join(' | ')} |`),
  ];
  return lines.join('\n');
}
