import { describe, expect, it } from 'vitest';
import { member, roomWith } from '../rooms/roomFixture.ts';
import { peopleNow } from './people.ts';

describe('peopleNow', () => {
  it('counts connected screens by role, and the rest as elsewhere', () => {
    const rooms = [
      roomWith([
        member({ role: 'host' }),
        member({ role: 'player' }),
        member({ role: 'player', connected: false }),
      ]),
      roomWith([member({ role: 'player' }), member({ role: 'watcher' })]),
    ];

    expect(peopleNow(rooms, 7)).toEqual({ hosts: 1, players: 2, watchers: 1, elsewhere: 3 });
  });
});
