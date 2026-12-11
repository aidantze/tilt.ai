import { describe, expect, it } from 'vitest';
import { seriesTable, toCsv } from './csv';

describe('toCsv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(toCsv({ columns: ['a', 'b'], rows: [['x,y', 'say "hi"'], [1, null]] })).toBe('a,b\r\n"x,y","say ""hi"""\r\n1,');
  });
  it('defuses spreadsheet formulas in text but not numbers', () => {
    expect(toCsv({ columns: ['t'], rows: [['=SUM(A1)'], [-0.5]] })).toBe("t\r\n'=SUM(A1)\r\n-0.5");
  });
});

describe('seriesTable', () => {
  it('zips parallel arrays', () => {
    expect(seriesTable({ d: ['a', 'b'], v: [1, 2] })).toEqual({ columns: ['d', 'v'], rows: [['a', 1], ['b', 2]] });
  });
});
