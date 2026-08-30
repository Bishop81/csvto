import { readFile, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  CONVERSIONS, listSheets, parseCsv, parseJson, parseXlsx,
  queryTable, toCsv, toJson, toMarkdown, toPdf, toSql, toXlsx, toXml,
  unmappableCharacters, type ConversionSpec, type Table,
} from '@csvto/core';

const baseInput = {
  input_path: z.string().describe('Absolute path to the source file on this machine.'),
  output_path: z.string().optional().describe('Where to write the result. Defaults to the input path with a new extension.'),
  has_header: z.boolean().optional().describe('Treat the first row as column names. Default true.'),
  max_rows: z.number().int().positive().optional().describe('Stop after this many data rows.'),
};

const extraInput: Record<string, Record<string, z.ZodTypeAny>> = {
  'csv-to-json': {
    shape: z.enum(['objects', 'arrays']).optional().describe('objects gives one object per row keyed by column name (default).'),
    indent: z.number().int().min(0).max(8).optional().describe('Indent width. 0 for compact output.'),
  },
  'csv-to-excel': { sheet_name: z.string().optional().describe('Worksheet name. Defaults to Sheet1.') },
  'csv-to-pdf': {
    title: z.string().optional().describe('Optional title printed above the table.'),
    orientation: z.enum(['portrait', 'landscape']).optional().describe('Use landscape for wide tables.'),
    page_size: z.enum(['a4', 'letter', 'legal']).optional().describe('Page size. Default a4.'),
  },
  'excel-to-csv': { sheet: z.string().optional().describe('Worksheet name. Defaults to the first sheet.') },
  'csv-to-xml': {
    root_element: z.string().optional().describe('Root element name. Default "rows".'),
    row_element: z.string().optional().describe('Per-record element name. Default "row".'),
  },
  'csv-to-sql': {
    table_name: z.string().optional().describe('Target table name. Default "my_table".'),
    dialect: z.enum(['ansi', 'mysql', 'postgres']).optional().describe('Identifier quoting style.'),
    create_table: z.boolean().optional().describe('Include a CREATE TABLE statement. Default true.'),
  },
};

async function readTable(spec: ConversionSpec, args: Record<string, unknown>): Promise<{ table: Table; source: string }> {
  const source = resolve(args.input_path as string);
  const hasHeader = args.has_header as boolean | undefined;
  const maxRows = args.max_rows as number | undefined;

  if (spec.from === 'json') {
    return { table: parseJson(await readFile(source, 'utf8'), { maxRows }), source };
  }
  if (spec.from === 'xlsx') {
    const data = new Uint8Array(await readFile(source));
    return { table: parseXlsx(data, { sheet: args.sheet as string | undefined, hasHeader, maxRows }), source };
  }
  return { table: parseCsv(await readFile(source, 'utf8'), { hasHeader, maxRows }), source };
}

function emit(spec: ConversionSpec, table: Table, args: Record<string, unknown>): string | Uint8Array {
  switch (spec.id) {
    case 'csv-to-excel':
      return toXlsx(table, { sheetName: args.sheet_name as string | undefined });
    case 'csv-to-pdf':
      return toPdf(table, {
        title: args.title as string | undefined,
        orientation: args.orientation as 'portrait' | 'landscape' | undefined,
        pageSize: args.page_size as 'a4' | 'letter' | 'legal' | undefined,
      });
    case 'json-to-csv':
    case 'excel-to-csv':
      return toCsv(table);
    case 'csv-to-xml':
      return toXml(table, {
        rootElement: args.root_element as string | undefined,
        rowElement: args.row_element as string | undefined,
      });
    case 'csv-to-sql':
      return toSql(table, {
        tableName: args.table_name as string | undefined,
        dialect: args.dialect as 'ansi' | 'mysql' | 'postgres' | undefined,
        createTable: args.create_table as boolean | undefined,
      });
    case 'csv-to-markdown':
      return toMarkdown(table);
    default:
      return toJson(table, {
        shape: args.shape as 'objects' | 'arrays' | undefined,
        indent: args.indent as number | undefined,
      });
  }
}

function text(value: string) {
  return { content: [{ type: 'text' as const, text: value }] };
}

const server = new McpServer({ name: 'csvto', version: '0.2.0' });

server.registerTool(
  'inspect_file',
  {
    title: 'Inspect a CSV, JSON or Excel file',
    description:
      'Report the columns, row count and any parse warnings for a CSV, JSON or Excel file without loading the whole thing into the conversation. Use before converting so you know the shape of the data.',
    inputSchema: {
      input_path: baseInput.input_path,
      format: z.enum(['csv', 'json', 'xlsx']).optional().describe('Defaults to detection from the file extension.'),
      has_header: baseInput.has_header,
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const source = resolve(args.input_path);
    const ext = extname(source).toLowerCase();
    const format = args.format ?? (ext === '.json' ? 'json' : ext === '.xlsx' || ext === '.xlsm' ? 'xlsx' : 'csv');
    const spec = CONVERSIONS.find((c) => c.from === format)!;
    const { table } = await readTable(spec, args as unknown as Record<string, unknown>);

    const lines = [
      `${basename(source)} (${format}): ${table.meta.rowCount} rows, ${table.meta.columnCount} columns.`,
      `Columns: ${table.headers.join(', ')}`,
    ];
    if (format === 'xlsx') {
      lines.push(`Sheets: ${listSheets(new Uint8Array(await readFile(source))).join(', ')}`);
    }
    const sample = table.rows.slice(0, 3).map((row) => row.join(', '));
    if (sample.length > 0) lines.push(`First rows:\n${sample.join('\n')}`);
    if (table.meta.warnings.length > 0) lines.push(`Warnings: ${table.meta.warnings.join(' | ')}`);
    return text(lines.join('\n'));
  },
);

server.registerTool(
  'read_rows',
  {
    title: 'Read rows from a CSV, JSON or Excel file',
    description:
      'Read a slice of rows from a tabular file, with optional search and sorting, returning them as a compact table. Use this to look at part of a large file without pulling the whole thing into the conversation: ask for the rows you need rather than reading the file directly.',
    inputSchema: {
      input_path: baseInput.input_path,
      format: z.enum(['csv', 'json', 'xlsx']).optional().describe('Defaults to detection from the file extension.'),
      has_header: baseInput.has_header,
      filter: z.string().optional().describe('Case-insensitive text match across all columns.'),
      sort_column: z.string().optional().describe('Column name to sort by.'),
      sort_direction: z.enum(['asc', 'desc']).optional().describe('Default asc. Empty cells always sort last.'),
      offset: z.number().int().min(0).optional().describe('Rows to skip. Default 0.'),
      limit: z.number().int().min(1).max(500).optional().describe('Rows to return. Default 50, maximum 500.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const source = resolve(args.input_path);
    const ext = extname(source).toLowerCase();
    const format = args.format ?? (ext === '.json' ? 'json' : ext === '.xlsx' || ext === '.xlsm' ? 'xlsx' : 'csv');
    const spec = CONVERSIONS.find((c) => c.from === format)!;
    const { table } = await readTable(spec, args as unknown as Record<string, unknown>);

    const sortColumn = args.sort_column
      ? table.headers.findIndex((h) => h.toLowerCase() === args.sort_column!.toLowerCase())
      : undefined;
    if (args.sort_column && sortColumn === -1) {
      return text(`No column named "${args.sort_column}". Columns: ${table.headers.join(', ')}`);
    }

    const limit = args.limit ?? 50;
    const view = queryTable(table, {
      filter: args.filter,
      sortColumn: sortColumn === -1 ? undefined : sortColumn,
      sortDirection: args.sort_direction,
      offset: args.offset ?? 0,
      limit,
    });

    const header = [
      `${basename(source)}: showing ${view.rows.length} of ${view.matched} matching row(s), ${view.total} total.`,
      args.filter ? `Filter: "${args.filter}"` : '',
      view.offset + limit < view.matched
        ? `More rows available - call again with offset ${view.offset + limit}.`
        : '',
    ].filter(Boolean);

    return text([...header, '', toCsv({ ...table, rows: view.rows })].join('\n'));
  },
);

for (const spec of CONVERSIONS) {
  server.registerTool(
    spec.id.replace(/-/g, '_'),
    {
      title: `Convert ${spec.fromLabel} to ${spec.toLabel}`,
      description:
        `Convert a ${spec.fromLabel} file on this machine to ${spec.toLabel} and write it to disk. ` +
        'Returns a summary rather than the file contents, so large files do not fill the conversation. ' +
        'Runs locally: nothing is uploaded.' +
        (spec.id === 'csv-to-pdf'
          ? ' PDF text is limited to latin-1; characters outside it become question marks and are reported.'
          : '') +
        (spec.to === 'xlsx' || spec.from === 'csv'
          ? ' Types are inferred per column, so leading zeros and formatting survive instead of being mangled.'
          : ''),
      inputSchema: { ...baseInput, ...(extraInput[spec.id] ?? {}) },
    },
    async (args) => {
      const record = args as Record<string, unknown>;
      const { table, source } = await readTable(spec, record);
      const destination =
        (record.output_path as string | undefined) ??
        source.slice(0, source.length - extname(source).length) + '.' + spec.extension;

      const payload = emit(spec, table, record);
      await writeFile(destination, payload as never);

      const lines = [
        `Converted ${basename(source)} -> ${destination}`,
        `${table.meta.rowCount} rows, ${table.meta.columnCount} columns.`,
        `Columns: ${table.headers.join(', ')}`,
      ];
      if (table.meta.truncated) lines.push('Output was truncated by max_rows.');
      if (table.meta.warnings.length > 0) lines.push(`Warnings: ${table.meta.warnings.join(' | ')}`);
      if (spec.id === 'csv-to-pdf') {
        const lost = unmappableCharacters(table);
        if (lost.length > 0) {
          lines.push(`Warning: ${lost.length} character(s) outside latin-1 became question marks: ${lost.slice(0, 12).join(' ')}.`);
        }
      }
      lines.push('Conversion ran locally. No file contents were uploaded anywhere.');
      return text(lines.join('\n'));
    },
  );
}

await server.connect(new StdioServerTransport());
