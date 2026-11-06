import { describe, expect, it } from 'vitest';
import { bestGrid } from '@/screens/game/imageGrid';

describe('bestGrid', () => {
  it('puts three pictures in a row across a wide box', () => {
    const shape = bestGrid(3, { width: 1200, height: 300 });

    expect(shape).toEqual({ columns: 3, rows: 1 });
  });

  it('stacks them in a tall, narrow box', () => {
    const shape = bestGrid(3, { width: 300, height: 900 });

    expect(shape).toEqual({ columns: 1, rows: 3 });
  });

  it('makes four a square in a square box', () => {
    const shape = bestGrid(4, { width: 800, height: 600 });

    expect(shape).toEqual({ columns: 2, rows: 2 });
  });

  it('gives one picture the whole box', () => {
    const shape = bestGrid(1, { width: 500, height: 500 });

    expect(shape).toEqual({ columns: 1, rows: 1 });
  });

  it('lays up to three in a row before the box is measured', () => {
    const shape = bestGrid(5, { width: 0, height: 0 });

    expect(shape).toEqual({ columns: 3, rows: 2 });
  });
});
