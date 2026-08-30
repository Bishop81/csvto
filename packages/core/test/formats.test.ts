import { describe, expect, it } from 'vitest';
import {
  CONVERSIONS, createTable, parseCsv, parseJson, parseXlsx,
  toCsv, toMarkdown, toSql, toXlsx, toXml,
} from '../src/index.js';

describe('toCsv', () => {
  it('quotes only what needs quoting', () => {
    const table = createTable(['a', 'b'], [['plain', 'has,comma'], ['has"quote', 'has\nnewline']]);
    expect(toCsv(table)).toBe('a,b\nplain,"has,comma"\n"has""quote","has\nnewline"');
  });

  it('round-trips through parseCsv unchanged', () => {
    const original = 'name,note\n"Doe, Jane","said ""hi"""\nAda,plain';
    const once = parseCsv(original);
    const back = parseCsv(toCsv(once));
    expect(back.rows).toEqual(once.rows);
    expect(back.headers).toEqual(once.headers);
  });

  it('writes empty strings for nulls', () => {
    expect(toCsv(parseCsv('a,b\n1,'))).toBe('a,b\n1,');
  });
});

describe('parseJson', () => {
  it('reads an array of objects and unions the keys', () => {
    const table = parseJson('[{"a":1,"b":2},{"a":3,"c":4}]');
    expect(table.headers).toEqual(['a', 'b', 'c']);
    expect(table.rows).toEqual([[1, 2, null], [3, null, 4]]);
  });

  it('finds a nested array rather than giving up', () => {
    const table = parseJson('{"ok":true,"data":[{"id":1}]}');
    expect(table.headers).toEqual(['id']);
    expect(table.meta.warnings[0]).toContain('data');
  });

  it('serialises nested values instead of dropping them', () => {
    const table = parseJson('[{"tags":["a","b"],"meta":{"x":1}}]');
    expect(table.rows[0]).toEqual(['["a","b"]', '{"x":1}']);
  });

  it('reports invalid JSON without throwing', () => {
    const table = parseJson('{not json');
    expect(table.rows).toHaveLength(0);
    expect(table.meta.warnings[0]).toContain('not valid JSON');
  });

  it('handles a single object as one row', () => {
    expect(parseJson('{"a":1}').rows).toEqual([[1]]);
  });
});

describe('parseXlsx', () => {
  it('reads back what toXlsx wrote', () => {
    const source = parseCsv('name,qty\nWidget,5\nGadget,10');
    const table = parseXlsx(toXlsx(source));
    expect(table.headers).toEqual(['name', 'qty']);
    expect(table.rows).toEqual([['Widget', 5], ['Gadget', 10]]);
  });
});

describe('toXml', () => {
  it('escapes markup and makes element names valid', () => {
    const table = createTable(['first name', '2nd'], [['a & b', '<tag>']]);
    const xml = toXml(table);
    expect(xml).toContain('<first_name>a &amp; b</first_name>');
    expect(xml).toContain('<_2nd>&lt;tag&gt;</_2nd>');
  });
});

describe('toSql', () => {
  it('escapes quotes and infers column types', () => {
    const table = parseCsv('name,qty,ok\nO\'Brien,5,true');
    const sql = toSql(table, { tableName: 'people' });
    expect(sql).toContain("'O''Brien'");
    expect(sql).toContain('"qty" INTEGER');
    expect(sql).toContain('"ok" BOOLEAN');
  });

  it('uses backticks for mysql', () => {
    expect(toSql(parseCsv('a\n1'), { dialect: 'mysql' })).toContain('`a`');
  });

  it('writes NULL for missing values', () => {
    expect(toSql(parseCsv('a,b\n1,'), { createTable: false })).toContain('NULL');
  });
});

describe('toMarkdown', () => {
  it('builds an aligned table and escapes pipes', () => {
    const md = toMarkdown(createTable(['a', 'b'], [['x|y', 'z']]));
    const lines = md.split('\n');
    expect(lines[0]).toContain('| a');
    expect(lines[1]).toMatch(/^\| :--/);
    expect(md).toContain('x\\|y');
  });
});

describe('conversion registry', () => {
  it('has unique ids and slugs', () => {
    expect(new Set(CONVERSIONS.map((c) => c.id)).size).toBe(CONVERSIONS.length);
    expect(new Set(CONVERSIONS.map((c) => c.slug)).size).toBe(CONVERSIONS.length);
  });

  it('gives every conversion a source accept list', () => {
    CONVERSIONS.forEach((c) => expect(c.sourceAccept.length).toBeGreaterThan(0));
  });
});
