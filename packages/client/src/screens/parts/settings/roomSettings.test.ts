import { LiveRules } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { liveTabs, ROOM_SETTINGS, voiceLinkProblem } from '@/screens/parts/settings/roomSettings';

describe('ROOM_SETTINGS', () => {
  it('marks as live exactly the rules the server lets change mid-game, plus the way in', () => {
    const live = ROOM_SETTINGS.filter((setting) => setting.live).map((setting) => setting.id);

    expect(live.sort()).toEqual(
      [...Object.keys(LiveRules.shape), 'password', 'listed', 'voiceLink'].sort(),
    );
  });

  it('gives every setting an id of its own', () => {
    const ids = ROOM_SETTINGS.map((setting) => setting.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('liveTabs', () => {
  it('leaves out the tabs a running game has nothing to change under', () => {
    const tabs = liveTabs().map(({ tab }) => tab);

    expect(tabs).toEqual(['access', 'rules', 'time', 'sound']);
  });
});

describe('voiceLinkProblem', () => {
  it('accepts nothing at all, or an https link', () => {
    expect(voiceLinkProblem('')).toBeNull();
    expect(voiceLinkProblem('https://discord.gg/abc')).toBeNull();
  });

  it('turns away anything else', () => {
    expect(voiceLinkProblem('http://discord.gg/abc')).toBe('newGame.voiceLinkInvalid');
    expect(voiceLinkProblem('discord.gg/abc')).toBe('newGame.voiceLinkInvalid');
  });
});
