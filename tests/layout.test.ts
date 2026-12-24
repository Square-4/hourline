import { describe, expect, it } from 'vitest';
import { drawnSpan, layoutDay } from '../src/lib/layout';

const cols = (spans: [string, number, number][]) => {
  const placed = layoutDay(spans.map(([id, start, end]) => ({ id, start, end })));
  return Object.fromEntries([...placed].map(([id, p]) => [id, `${p.column}/${p.columns}`]));
};

describe('layoutDay', () => {
  it('gives a lone event the full width', () => {
    expect(cols([['a', 540, 600]])).toEqual({ a: '0/1' });
  });

  it('puts two overlapping events side by side', () => {
    expect(cols([['a', 540, 660], ['b', 600, 720]])).toEqual({ a: '0/2', b: '1/2' });
  });

  it('treats back-to-back events as not overlapping', () => {
    expect(cols([['a', 540, 600], ['b', 600, 660]])).toEqual({ a: '0/1', b: '0/1' });
  });

  it('reuses a freed column inside one cluster', () => {
    // a overlaps b and c; b ends before c starts, so c takes b's column.
    expect(cols([['a', 540, 780], ['b', 540, 600], ['c', 660, 720]])).toEqual({ a: '0/2', b: '1/2', c: '1/2' });
  });

  it('keeps separate clusters independent', () => {
    expect(cols([['a', 540, 600], ['b', 540, 600], ['c', 720, 780]])).toEqual({ a: '0/2', b: '1/2', c: '0/1' });
  });

  it('handles ten events in the same hour', () => {
    const spans = Array.from({ length: 10 }, (_, i) => [`e${i}`, 600, 660] as [string, number, number]);
    const result = cols(spans);
    expect(new Set(Object.values(result)).size).toBe(10);
    expect(Object.values(result).every((v) => v.endsWith('/10'))).toBe(true);
  });

  it('widens an event across free columns to its right', () => {
    const placed = layoutDay([
      { id: 'a', start: 540, end: 780 },
      { id: 'b', start: 540, end: 600 },
      { id: 'c', start: 540, end: 600 },
      { id: 'd', start: 660, end: 720 },
    ]);
    // b and c fill columns 1 and 2 from 9 to 10; d starts at 11, so it can
    // take both of them.
    expect(placed.get('d')).toMatchObject({ column: 1, columns: 3, span: 2 });
    expect(placed.get('a')).toMatchObject({ column: 0, span: 1 });
  });

  it('chains overlaps into one cluster', () => {
    // a-b overlap, b-c overlap, a-c do not: still one cluster of 2 columns.
    expect(cols([['a', 540, 620], ['b', 600, 700], ['c', 680, 760]])).toEqual({ a: '0/2', b: '1/2', c: '0/2' });
  });

  it('draws very short events tall enough to read, inside the day', () => {
    expect(drawnSpan(540, 555)).toEqual({ start: 540, end: 570 });
    expect(drawnSpan(540, 600)).toEqual({ start: 540, end: 600 });
    expect(drawnSpan(1425, 1440)).toEqual({ start: 1410, end: 1440 });
  });
});
