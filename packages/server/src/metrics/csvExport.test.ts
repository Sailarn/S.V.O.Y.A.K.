import { describe, expect, it } from 'vitest';
import { toCsv } from './csvExport.ts';

describe('toCsv', () => {
  it('writes a header, then a line a row, quoting what needs it', () => {
    const csv = toCsv([
      { name: 'Гра, перша', pin: '123456', ended: null },
      { name: 'Say "hi"', pin: '654321', ended: 5 },
    ]);

    expect(csv).toBe('name,pin,ended\n"Гра, перша",123456,\n"Say ""hi""",654321,5\n');
  });

  it('is empty for no rows', () => {
    expect(toCsv([])).toBe('');
  });
});
