import { describe, expect, it } from 'vitest';
import { roomIdOfLink, roomRoute } from '@/routes';

describe('roomIdOfLink', () => {
  it('finds the room in a game link, whatever address it was made for', () => {
    expect(roomIdOfLink(`https://svoyak.example${roomRoute('abc-123')}`)).toBe('abc-123');
    expect(roomIdOfLink(`http://192.168.1.5:5173${roomRoute('abc-123')}/`)).toBe('abc-123');
  });

  it('is null for anything that is not a game link', () => {
    expect(roomIdOfLink('https://svoyak.example/join')).toBeNull();
    expect(roomIdOfLink('WIFI:S:home;T:WPA;P:secret;;')).toBeNull();
    expect(roomIdOfLink('just text')).toBeNull();
  });
});
