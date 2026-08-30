import { toObjects, type Table } from '../table.js';

export interface JsonEmitOptions {
  shape?: 'objects' | 'arrays';
  indent?: number;
}

export function toJson(table: Table, options: JsonEmitOptions = {}): string {
  const { shape = 'objects', indent = 2 } = options;
  const payload = shape === 'objects' ? toObjects(table) : [table.headers, ...table.rows];
  return JSON.stringify(payload, null, indent);
}
