import { describe, expect, it } from 'vitest';
import { pointsTyped } from '@/screens/game/scoreChange';

describe('pointsTyped', () => {
  it('takes the sign from the mark: right never costs, wrong never earns, a pass is nothing', () => {
    expect(pointsTyped('150', 'right')).toBe(150);
    expect(pointsTyped('150', 'wrong')).toBe(-150);
    expect(pointsTyped('-150', 'right')).toBe(150);
    expect(pointsTyped('150', 'pass')).toBe(0);
    expect(pointsTyped('0', 'wrong')).toBe(0);
  });

  it('keeps the sign as typed when the line is nobody’s answer', () => {
    expect(pointsTyped('−150', null)).toBe(-150);
    expect(pointsTyped('150', null)).toBe(150);
  });

  it('refuses anything that is no whole number', () => {
    expect(pointsTyped('', 'right')).toBeNull();
    expect(pointsTyped('1.5', 'wrong')).toBeNull();
  });
});
