import { describe, expect, it, vi } from 'vitest';
import { createMediaDeck, type DeckElement } from '@/lib/media/mediaDeck.ts';

function fakeElement(): DeckElement {
  return {
    src: '',
    muted: false,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
    remove: vi.fn(),
  };
}

describe('createMediaDeck', () => {
  it('hands out the same few elements again and again', () => {
    const deck = createMediaDeck({ size: 1, create: fakeElement });

    const first = deck.claim('audio');
    deck.release(first);
    const second = deck.claim('audio');

    expect(second).toBe(first);
  });

  it('keeps audio and video apart', () => {
    const deck = createMediaDeck({ size: 1, create: fakeElement });

    expect(deck.claim('audio')).not.toBe(deck.claim('video'));
  });

  it('makes a fresh element when every pooled one is in use', () => {
    const deck = createMediaDeck({ size: 1, create: fakeElement });

    const pooled = deck.claim('video');
    const extra = deck.claim('video');

    expect(extra).not.toBe(pooled);
  });

  it('stops and empties an element when it is given back', () => {
    const deck = createMediaDeck({ size: 1, create: fakeElement });
    const element = deck.claim('audio');

    deck.release(element);

    expect(element.pause).toHaveBeenCalled();
    expect(element.removeAttribute).toHaveBeenCalledWith('src');
    expect(element.remove).toHaveBeenCalled();
  });

  it('unlocks every free element by playing it once, unmuted, then stopping it', async () => {
    const deck = createMediaDeck({ size: 2, create: fakeElement });
    const busy = deck.claim('audio');

    deck.unlock();
    await Promise.resolve();

    const free = deck.claim('audio');
    expect(free.play).toHaveBeenCalled();
    expect(free.pause).toHaveBeenCalled();
    expect(busy.play).not.toHaveBeenCalled();
  });

  it('unlocks each element only once, and says when every one is', async () => {
    const deck = createMediaDeck({ size: 1, create: fakeElement });

    expect(deck.allUnlocked()).toBe(false);
    deck.unlock();
    await Promise.resolve();
    deck.unlock();
    await Promise.resolve();

    const audio = deck.claim('audio');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(deck.allUnlocked()).toBe(true);
  });
});
