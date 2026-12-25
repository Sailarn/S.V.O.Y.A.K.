import { DEFAULT_SOUND_MAP, type GameView, type RoomView } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { toolState } from '@/screens/game/tools/toolState.ts';

const game: GameView = {
  rounds: [],
  roundIndex: 0,
  pickerSeat: 1,
  open: null,
  pausedSince: null,
  pausedFor: null,
  final: null,
  show: null,
  intro: { name: '', authors: [], themes: [] },
  pickDeadline: null,
};
type ToolRoom = Pick<RoomView, 'phase' | 'game' | 'rules'>;
const rules = {
  thinkSeconds: 25,
  answerSeconds: 25,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  autoPause: true,
  soundMap: DEFAULT_SOUND_MAP,
};
const lobby: ToolRoom = { phase: 'lobby', game: null, rules };
const board: ToolRoom = { phase: 'playing', game, rules };

describe('toolState', () => {
  it('keeps the game tools for once the game has started', () => {
    expect(toolState('round', lobby).unavailableKey).toBe('tools.unavailable.notStarted');
  });

  it('starts the game over only once there is a game', () => {
    expect(toolState('restart', lobby).unavailableKey).toBe('tools.unavailable.notStarted');
    expect(toolState('restart', board).unavailableKey).toBeUndefined();
    expect(toolState('restart', { ...board, phase: 'ended' }).unavailableKey).toBeUndefined();
  });

  it('refuses to change the round while a question is open, or once the game is over', () => {
    const open = { ...board, game: { ...game, open: {} as GameView['open'] } };

    expect(toolState('round', open).unavailableKey).toBe('tools.unavailable.questionOpen');
    expect(toolState('round', { ...board, phase: 'ended' }).unavailableKey).toBe(
      'tools.unavailable.ended',
    );
    expect(toolState('round', board).unavailableKey).toBeUndefined();
  });

  it('edits the board on the same terms as changing the round', () => {
    const open = { ...board, game: { ...game, open: {} as GameView['open'] } };

    expect(toolState('board', open).unavailableKey).toBe('tools.unavailable.questionOpen');
    expect(toolState('board', board).unavailableKey).toBeUndefined();
  });

  it("shows the media switch's own position", () => {
    const quiet = { ...board, rules: { ...rules, watchersOnlySound: true } };

    expect(toolState('mediaSound', quiet).switchedOn).toBe(true);
    expect(toolState('mediaSound', board).switchedOn).toBe(false);
    expect(toolState('autoPause', board).switchedOn).toBe(true);
  });

  it('leaves the room tools always within reach', () => {
    expect(toolState('share', lobby)).toEqual({
      titleKey: 'tools.items.share.title',
      hintKey: 'tools.items.share.hint',
    });
  });

  it('corrects scores at any moment of a running game, a question open or not', () => {
    const open = { ...board, game: { ...game, open: {} as GameView['open'] } };

    expect(toolState('scores', open).unavailableKey).toBeUndefined();
    expect(toolState('scores', lobby).unavailableKey).toBe('tools.unavailable.notStarted');
    expect(toolState('scores', { ...board, phase: 'ended' }).unavailableKey).toBe(
      'tools.unavailable.ended',
    );
  });

  it('moves people between seats from the lobby on, until the end', () => {
    expect(toolState('seats', lobby).unavailableKey).toBeUndefined();
    expect(toolState('seats', { ...board, phase: 'ended' }).unavailableKey).toBe(
      'tools.unavailable.ended',
    );
  });

  it('does not edit the board of a final', () => {
    const round = { kind: 'final' } as GameView['rounds'][number];
    const final = { ...board, game: { ...game, rounds: [round] } };

    expect(toolState('board', final).unavailableKey).toBe('tools.unavailable.final');
    expect(toolState('round', final).unavailableKey).toBeUndefined();
  });
});
