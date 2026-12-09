import type { PackUploadResult } from '@svoyak/protocol';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  isReadyToCreate,
  PLAYER_LIMITS,
  rulesAreDefault,
  useNewGame,
} from '@/state/newGame';

const pack: PackUploadResult = {
  packId: 'abc',
  packKey: 'key',
  fileName: 'pack.siq',
  bytes: 10,
  summary: {
    name: 'Pack',
    authors: [],
    questions: 1,
    rounds: [],
    specials: {},
    media: { image: 0, audio: 0, video: 0 },
  },
  report: { missing: [], unused: [], external: [], oversize: [], fetched: [], failed: [] },
};

describe('new game setup', () => {
  beforeEach(() => useNewGame.getState().reset());

  it('starts with no pack, no name and the default rules', () => {
    const state = useNewGame.getState();

    expect(state.pack).toBeNull();
    expect(state.packStatus).toBe('none');
    expect(state.name).toBe('');
    expect(state.players).toBe(PLAYER_LIMITS.default);
    expect(state.rules).toEqual(DEFAULT_RULES);
  });

  it('changes one rule without touching the others', () => {
    useNewGame.getState().applySettings({ rules: { falseStart: false } });

    expect(useNewGame.getState().rules).toEqual({ ...DEFAULT_RULES, falseStart: false });
  });

  it('puts every rule back to its default in one go, and knows when they already are', () => {
    useNewGame.getState().applySettings({ rules: { falseStart: false, thinkSeconds: 40 } });
    const changed = rulesAreDefault(useNewGame.getState().rules);

    useNewGame.getState().resetRules();

    expect(changed).toBe(false);
    expect(useNewGame.getState().rules).toEqual(DEFAULT_RULES);
    expect(rulesAreDefault(useNewGame.getState().rules)).toBe(true);
  });

  it('takes a preset over the default rules, keeping the sounds', () => {
    useNewGame.getState().applySettings({ rules: { falseStart: false } });
    const sounds = useNewGame.getState().rules.soundMap;

    useNewGame.getState().applyPreset({ players: 7, rules: { thinkSeconds: 40 } });

    expect(useNewGame.getState().players).toBe(7);
    expect(useNewGame.getState().rules).toEqual({
      ...DEFAULT_RULES,
      thinkSeconds: 40,
      soundMap: sounds,
    });
  });

  it('starts private, and takes the way in from the settings fields', () => {
    expect(useNewGame.getState().listed).toBe(false);

    useNewGame.getState().applySettings({ listed: true, voiceLink: 'https://meet.example' });

    expect(useNewGame.getState().listed).toBe(true);
    expect(useNewGame.getState().voiceLink).toBe('https://meet.example');
  });

  it('is not ready to create with a voice link the server would refuse', () => {
    expect(isReadyToCreate({ name: 'Гра', pack, voiceLink: 'http://plain.example' })).toBe(false);
    expect(isReadyToCreate({ name: 'Гра', pack, voiceLink: 'https://ok.example' })).toBe(true);
    expect(isReadyToCreate({ name: 'Гра', pack, voiceLink: '' })).toBe(true);
  });

  it('forgets the pack and its progress when it is cleared', () => {
    useNewGame.setState({ pack, packStatus: 'ready', packProgress: 1 });

    useNewGame.getState().clearPack();

    expect(useNewGame.getState().pack).toBeNull();
    expect(useNewGame.getState().packStatus).toBe('none');
    expect(useNewGame.getState().packProgress).toBe(0);
  });
});

describe('isReadyToCreate', () => {
  it('needs both a pack and a name', () => {
    expect(isReadyToCreate({ pack, name: 'Гра у четвер', voiceLink: '' })).toBe(true);
    expect(isReadyToCreate({ pack, name: '   ', voiceLink: '' })).toBe(false);
    expect(isReadyToCreate({ pack: null, name: 'Гра у четвер', voiceLink: '' })).toBe(false);
  });
});
