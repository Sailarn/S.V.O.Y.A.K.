import { describe, expect, it } from 'vitest';
import { amountWithin } from '@/components/forms/amount';

const limits = { lowest: 200, highest: 5000, step: 100 };

describe('amountWithin', () => {
  it('takes an amount the limits allow as it is', () => {
    expect(amountWithin('1500', limits)).toBe(1500);
  });

  it('moves an amount between steps to the nearest one', () => {
    expect(amountWithin('1449', limits)).toBe(1400);
    expect(amountWithin('1450', limits)).toBe(1500);
  });

  it('keeps an amount within the lowest and the highest', () => {
    expect(amountWithin('50', limits)).toBe(200);
    expect(amountWithin('99999', limits)).toBe(5000);
  });

  it('reads spaces in a big number', () => {
    expect(amountWithin('4 300', limits)).toBe(4300);
  });

  it('gives the lowest for an empty field or one that is not a number', () => {
    expect(amountWithin('', limits)).toBe(200);
    expect(amountWithin('abc', limits)).toBe(200);
  });

  it('allows any whole amount when there is no step', () => {
    expect(amountWithin('1234.6', { lowest: 0, highest: 9000, step: 0 })).toBe(1235);
  });

  it('never steps past the highest when it is off the steps', () => {
    expect(amountWithin('5260', { lowest: 0, highest: 5260, step: 100 })).toBe(5260);
  });
});
