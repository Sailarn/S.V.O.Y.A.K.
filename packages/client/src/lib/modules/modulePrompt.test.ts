import { MODULE_API } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { MODULE_PROMPT } from '@/lib/modules/modulePrompt';

describe('MODULE_PROMPT', () => {
  it('fits a free chat model: under ~5k tokens (D-13), at about four characters a token', () => {
    expect(MODULE_PROMPT.length).toBeLessThan(5_000 * 4);
  });

  it('names the API version it was written for, so an old copy fails loudly', () => {
    expect(MODULE_PROMPT).toContain(`module API ${MODULE_API}`);
  });

  it('describes every call the bridge gives a module', () => {
    for (const call of [
      'save',
      'show',
      'onInput',
      'onView',
      'input',
      'timer.start',
      'onTimer',
      'race.open',
      'onRace',
      'media.play',
      'finish',
      'onEndRequested',
    ]) {
      expect(MODULE_PROMPT).toContain(`game.${call}`);
    }
  });

  it('has the model check its own work, and ask how points move, before it answers', () => {
    expect(MODULE_PROMPT).toContain('## Before you answer, check');
    expect(MODULE_PROMPT).toContain('how points are won and lost');
  });
});
