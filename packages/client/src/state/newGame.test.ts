import type { PackUploadResult } from '@svoyak/protocol';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RULES, isReadyToCreate, PLAYER_LIMITS, useNewGame } from '@/state/newGame';

const pack: PackUploadResult = {
  packId: 'abc',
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
    useNewGame.getState().setRule('falseStart', false);

    expect(useNewGame.getState().rules).toEqual({ ...DEFAULT_RULES, falseStart: false });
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
    expect(isReadyToCreate({ pack, name: 'Гра у четвер' })).toBe(true);
    expect(isReadyToCreate({ pack, name: '   ' })).toBe(false);
    expect(isReadyToCreate({ pack: null, name: 'Гра у четвер' })).toBe(false);
  });
});
