import { describe, expect, it } from 'vitest';
import { CONVERSIONS, parseCsv, toJson, toObjects, toXlsx } from '../src/index.js';

describe('parseCsv', () => {
  it('reads headers and rows', () => {
    const table = parseCsv('name,age\nAda,36\nGrace,45');
    expect(table.headers).toEqual(['name', 'age']);
    expect(table.rows).toEqual([['Ada', 36], ['Grace', 45]]);
    expect(table.meta.rowCount).toBe(2);
  });

  it('honours quoted fields containing delimiters and newlines', () => {
    const table = parseCsv('name,note\n"Doe, Jane","line one\nline two"');
    expect(table.rows[0]).toEqual(['Doe, Jane', 'line one\nline two']);
  });

  it('pads ragged rows to a rectangle', () => {
    const table = parseCsv('a,b,c\n1,2');
    expect(table.rows[0]).toEqual([1, 2, null]);
    expect(table.meta.columnCount).toBe(3);
  });

  it('deduplicates and fills blank headers', () => {
    const table = parseCsv('id,,id\n1,2,3');
    expect(table.headers).toEqual(['id', 'column_2', 'id_2']);
  });

  it('does not mangle values that only look numeric', () => {
    const table = parseCsv('zip,phone,version\n01234,+441234567890,1.10');
    expect(table.rows[0]).toEqual(['01234', '+441234567890', '1.10']);
  });

  it('infers booleans and nulls', () => {
    const table = parseCsv('active,deleted,note\ntrue,false,');
    expect(table.rows[0]).toEqual([true, false, null]);
  });

  it('supports headerless input', () => {
    const table = parseCsv('1,2\n3,4', { hasHeader: false });
    expect(table.headers).toEqual(['column_1', 'column_2']);
    expect(table.rows).toHaveLength(2);
  });

  it('truncates at maxRows and flags it', () => {
    const table = parseCsv('n\n1\n2\n3', { maxRows: 2 });
    expect(table.rows).toHaveLength(2);
    expect(table.meta.truncated).toBe(true);
  });

  it('returns an empty table with a warning for empty input', () => {
    const table = parseCsv('   ');
    expect(table.rows).toHaveLength(0);
    expect(table.meta.warnings.length).toBeGreaterThan(0);
  });

  it('detects semicolon delimiters', () => {
    const table = parseCsv('a;b\n1;2');
    expect(table.headers).toEqual(['a', 'b']);
    expect(table.rows[0]).toEqual([1, 2]);
  });
});

describe('emitters', () => {
  const table = parseCsv('name,age\nAda,36');

  it('emits objects by default', () => {
    expect(JSON.parse(toJson(table))).toEqual([{ name: 'Ada', age: 36 }]);
  });

  it('emits arrays on request', () => {
    expect(JSON.parse(toJson(table, { shape: 'arrays' }))).toEqual([
      ['name', 'age'],
      ['Ada', 36],
    ]);
  });

  it('maps rows to objects with nulls for missing cells', () => {
    expect(toObjects(parseCsv('a,b\n1'))).toEqual([{ a: 1, b: null }]);
  });

  it('writes a real xlsx file signature', () => {
    const bytes = toXlsx(table);
    expect(bytes.length).toBeGreaterThan(0);
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
  });
});

describe('conversion registry', () => {
  it('has unique ids and slugs', () => {
    expect(new Set(CONVERSIONS.map((c) => c.id)).size).toBe(CONVERSIONS.length);
    expect(new Set(CONVERSIONS.map((c) => c.slug)).size).toBe(CONVERSIONS.length);
  });
});

describe('column-level type inference', () => {
  it('keeps a whole column as text when any value would be mangled', () => {
    const table = parseCsv('zip\n01234\n90210');
    expect(table.rows.map((r) => r[0])).toEqual(['01234', '90210']);
  });

  it('converts a column only when every value round-trips exactly', () => {
    const table = parseCsv('amount\n1250.5\n99');
    expect(table.rows.map((r) => r[0])).toEqual([1250.5, 99]);
  });

  it('refuses a column where a value loses formatting', () => {
    const table = parseCsv('amount\n1250.50\n99');
    expect(table.rows.map((r) => r[0])).toEqual(['1250.50', '99']);
  });

  it('never mixes types within one column', () => {
    const table = parseCsv('zip,amount\n01234,10\n90210,20');
    const types = table.headers.map((_, index) =>
      new Set(table.rows.map((row) => typeof row[index])),
    );
    types.forEach((set) => expect(set.size).toBe(1));
  });

  it('ignores blanks when deciding a column type', () => {
    const table = parseCsv('n\n1\n\n3');
    expect(table.rows.map((r) => r[0])).toEqual([1, 3]);
  });
});
