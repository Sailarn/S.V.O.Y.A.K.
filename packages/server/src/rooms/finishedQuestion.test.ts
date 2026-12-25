import { describe, expect, it } from 'vitest';
import { finishedQuestion, keepRecap } from './finishedQuestion.ts';
import { setCellPlayed } from './game/board.ts';
import { pack, pickShown } from './game/fixture.ts';
import type { Cell } from './game/record.ts';
import { closeQuestion } from './game/rounds.ts';
import { giveUpQuestion } from './game/verdict.ts';
import { beginPlay, restartGame, startGame } from './lifecycle.ts';
import { noteQuestion } from './questionLines.ts';
import type { RoomRecord } from './room.ts';
import { member, roomWith } from './roomFixture.ts';

const SEATS = [1, 2];
const CELL: Cell = { themeIndex: 0, questionIndex: 0 };

function playing(): { room: RoomRecord; game: NonNullable<RoomRecord['game']> } {
  const room = roomWith(SEATS.map((seat) => member({ seat, name: `Гравець ${seat}` })));
  startGame(room);
  beginPlay(room, pack);
  if (!room.game) throw new Error('no game');
  room.game.show = null;
  return { room, game: room.game };
}

/** Opens a cell; hands back its heading in the feed. */
function open({ room, game }: ReturnType<typeof playing>): string {
  pickShown(game, pack, CELL, SEATS);
  const heading = noteQuestion(room);
  if (!heading) throw new Error('no heading');
  return heading;
}

/** Ends the open question with nobody scoring, back to the board. */
function finish({ room, game }: ReturnType<typeof playing>): void {
  giveUpQuestion(game, pack);
  noteQuestion(room);
  closeQuestion(game, SEATS);
  noteQuestion(room);
}

describe('a question looked at once it is over', () => {
  it('is what it showed, and its answer', () => {
    const table = playing();
    const heading = open(table);
    finish(table);
    const question = pack.rounds[0]?.themes[0]?.questions[0];

    expect(finishedQuestion(table.room, pack, heading)).toMatchObject({
      prompt: question?.prompt,
      reveal: { right: question?.right },
    });
  });

  it('stays closed while it is played', () => {
    const table = playing();
    const heading = open(table);

    expect(finishedQuestion(table.room, pack, heading)).toBeNull();
  });

  it('closes again when the host puts it back on the board, until it is played again', () => {
    const table = playing();
    const heading = open(table);
    finish(table);

    setCellPlayed(table.game, CELL, false);
    const putBack = finishedQuestion(table.room, pack, heading);
    open(table);
    const openAgain = finishedQuestion(table.room, pack, heading);
    finish(table);

    expect([putBack, openAgain]).toEqual([null, null]);
    expect(finishedQuestion(table.room, pack, heading)).not.toBeNull();
  });

  it('closes when the game is started over', () => {
    const table = playing();
    const heading = open(table);
    finish(table);

    restartGame(table.room);

    expect(finishedQuestion(table.room, pack, heading)).toBeNull();
  });

  it('is nothing for a line that is no heading', () => {
    expect(finishedQuestion(playing().room, pack, 'no-such-line')).toBeNull();
  });
});

describe('what a module says was played', () => {
  it('is kept for its cell, and forgotten when a later play says nothing', () => {
    const table = playing();
    open(table);

    keepRecap(table.game, [{ text: 'Пісня', answer: 'Океан Ельзи' }]);
    const kept = { ...table.game.recaps };
    keepRecap(table.game, undefined);

    expect(kept).toEqual({ '0:0:0': [{ text: 'Пісня', answer: 'Океан Ельзи' }] });
    expect(table.game.recaps).toEqual({});
  });
});
