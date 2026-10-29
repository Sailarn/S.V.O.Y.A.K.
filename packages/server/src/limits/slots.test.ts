import { describe, expect, it } from 'vitest';
import { Slots } from './slots.ts';

describe('Slots', () => {
  it('gives a key its share and no more', () => {
    const slots = new Slots({ perKey: 2, inAll: 4 });

    const taken = [slots.take('a'), slots.take('a'), slots.take('a')];

    expect(taken.map((release) => release !== null)).toEqual([true, true, false]);
  });

  it('stops every key once all the slots are held', () => {
    const slots = new Slots({ perKey: 2, inAll: 3 });
    slots.take('a');
    slots.take('a');
    slots.take('b');

    expect(slots.take('c')).toBeNull();
  });

  it('has a slot free again once it is given back, once only', () => {
    const slots = new Slots({ perKey: 1, inAll: 2 });
    const release = slots.take('a');
    slots.take('b');

    release?.();
    release?.();

    expect([slots.take('a'), slots.take('c')].map((each) => each !== null)).toEqual([true, false]);
  });
});
