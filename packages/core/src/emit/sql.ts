import type { Cell, Table } from '../table.js';

export interface SqlEmitOptions {
  tableName?: string;
  dialect?: 'ansi' | 'mysql' | 'postgres';
  createTable?: boolean;
  batchSize?: number;
}

function identifier(raw: string, dialect: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_]/g, '_') || fallback;
  const safe = /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
  return dialect === 'mysql' ? `\`${safe}\`` : `"${safe}"`;
}

function literal(value: Cell): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function columnType(table: Table, index: number): string {
  const values = table.rows.map((row) => row[index]).filter((v) => v !== null && v !== undefined);
  if (values.length === 0) return 'TEXT';
  if (values.every((v) => typeof v === 'boolean')) return 'BOOLEAN';
  if (values.every((v) => typeof v === 'number')) {
    return values.every((v) => Number.isInteger(v as number)) ? 'INTEGER' : 'NUMERIC';
  }
  return 'TEXT';
}

export function toSql(table: Table, options: SqlEmitOptions = {}): string {
  const {
    tableName = 'my_table',
    dialect = 'ansi',
    createTable = true,
    batchSize = 100,
  } = options;

  const name = identifier(tableName, dialect, 'my_table');
  const columns = table.headers.map((header, index) =>
    identifier(header, dialect, `column_${index + 1}`),
  );
  const out: string[] = [];

  if (createTable) {
    const defs = columns.map((col, index) => `  ${col} ${columnType(table, index)}`);
    out.push(`CREATE TABLE ${name} (\n${defs.join(',\n')}\n);`, '');
  }

  for (let start = 0; start < table.rows.length; start += batchSize) {
    const batch = table.rows.slice(start, start + batchSize);
    const values = batch.map((row) => `  (${columns.map((_, i) => literal(row[i] ?? null)).join(', ')})`);
    out.push(`INSERT INTO ${name} (${columns.join(', ')}) VALUES\n${values.join(',\n')};`);
  }

  return out.join('\n');
}
