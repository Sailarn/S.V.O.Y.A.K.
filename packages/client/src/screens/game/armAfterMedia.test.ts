import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { armsAfterMedia, playableCount } from '@/screens/game/armAfterMedia.ts';

type Question = Pick<OpenQuestion, 'kind' | 'race' | 'reveal' | 'thinkDeadline'>;
const waiting: Question = { kind: 'simple', race: null, reveal: null, thinkDeadline: null };

describe('playableCount', () => {
  it('counts the clips the question waits for — audio and video the pack does not let run on', () => {
    const item = { placement: 'screen', source: 'pack', waitForFinish: true } as const;
    const prompt: OpenQuestion['prompt'] = [
      { ...item, kind: 'text', value: 'Хто це?', source: 'inline' },
      { ...item, kind: 'image', value: 'a.jpg' },
      { ...item, kind: 'audio', value: 'b.mp3', placement: 'background' },
      { ...item, kind: 'video', value: 'c.mp4' },
      { ...item, kind: 'audio', value: 'd.mp3', waitForFinish: false },
    ];

    expect(playableCount(prompt)).toBe(2);
  });
});

describe('armsAfterMedia', () => {
  it("opens the buzzers when the question's media ends and nobody has armed them yet", () => {
    expect(armsAfterMedia({ open: waiting, paused: false })).toBe(true);
  });

  it('leaves a re-arm after a wrong answer to the host', () => {
    expect(armsAfterMedia({ open: { ...waiting, thinkDeadline: 30_000 }, paused: false })).toBe(
      false,
    );
  });

  it('does nothing once armed, decided, paused, or for a question with no buzzer race', () => {
    const armed = { ...waiting, race: { openedAt: 1, winnerSeat: null } };
    const decided = { ...waiting, reveal: { right: ['x'], content: [] } };

    expect(armsAfterMedia({ open: armed, paused: false })).toBe(false);
    expect(armsAfterMedia({ open: decided, paused: false })).toBe(false);
    expect(armsAfterMedia({ open: waiting, paused: true })).toBe(false);
    expect(armsAfterMedia({ open: { ...waiting, kind: 'secret' }, paused: false })).toBe(false);
  });
});
