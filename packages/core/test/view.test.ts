import { describe, expect, it } from 'vitest';
import { columnTypes, parseCsv, queryTable } from '../src/index.js';

const table = parseCsv(
  'name,qty,active\nCharlie,10,true\nalice,2,false\nBravo,,true\ndelta,100,false',
);

describe('queryTable filtering', () => {
  it('matches case-insensitively across all columns', () => {
    expect(queryTable(table, { filter: 'ALICE' }).matched).toBe(1);
  });

  it('searches values, not just the first column', () => {
    expect(queryTable(table, { filter: '100' }).matched).toBe(1);
  });

  it('reports matched separately from total', () => {
    const result = queryTable(table, { filter: 'bravo' });
    expect(result.total).toBe(4);
    expect(result.matched).toBe(1);
  });

  it('ignores blank filters', () => {
    expect(queryTable(table, { filter: '   ' }).matched).toBe(4);
  });
});

describe('queryTable sorting', () => {
  it('sorts numbers numerically, not lexically', () => {
    const rows = queryTable(table, { sortColumn: 1 }).rows.map((r) => r[1]);
    expect(rows.slice(0, 3)).toEqual([2, 10, 100]);
  });

  it('sorts text case-insensitively', () => {
    const rows = queryTable(table, { sortColumn: 0 }).rows.map((r) => r[0]);
    expect(rows).toEqual(['alice', 'Bravo', 'Charlie', 'delta']);
  });

  it('pushes empty cells to the end regardless of direction', () => {
    expect(queryTable(table, { sortColumn: 1, sortDirection: 'asc' }).rows[3]![1]).toBeNull();
    expect(queryTable(table, { sortColumn: 1, sortDirection: 'desc' }).rows[3]![1]).toBeNull();
  });

  it('does not mutate the source table', () => {
    const before = table.rows.map((r) => r[0]);
    queryTable(table, { sortColumn: 0, sortDirection: 'desc' });
    expect(table.rows.map((r) => r[0])).toEqual(before);
  });
});

describe('queryTable pagination', () => {
  it('slices with offset and limit', () => {
    const result = queryTable(table, { offset: 1, limit: 2 });
    expect(result.rows).toHaveLength(2);
    expect(result.offset).toBe(1);
  });

  it('returns an empty page past the end without erroring', () => {
    expect(queryTable(table, { offset: 999, limit: 10 }).rows).toEqual([]);
  });

  it('filters before paginating', () => {
    const result = queryTable(table, { filter: 'true', offset: 0, limit: 10 });
    expect(result.rows).toHaveLength(result.matched);
  });
});

describe('columnTypes', () => {
  it('labels each column from its values', () => {
    expect(columnTypes(table)).toEqual(['text', 'number', 'boolean']);
  });

  it('labels an all-empty column as empty', () => {
    expect(columnTypes(parseCsv('a,b\n1,'))).toEqual(['number', 'empty']);
  });
});
