import { MAX_OWN_SOUNDS, MAX_SOUND_BYTES } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { nameOf, refusalOf } from '@/state/ownSounds';

describe('refusalOf', () => {
  it('takes a file within the limits', () => {
    expect(refusalOf({ size: MAX_SOUND_BYTES }, MAX_OWN_SOUNDS - 1)).toBeNull();
  });

  it('refuses a file past the size limit', () => {
    expect(refusalOf({ size: MAX_SOUND_BYTES + 1 }, 0)).toBe('tooLarge');
  });

  it('refuses one sound too many', () => {
    expect(refusalOf({ size: 1 }, MAX_OWN_SOUNDS)).toBe('tooMany');
  });
});

describe('nameOf', () => {
  it('names a sound after its file, without the extension', () => {
    expect(nameOf('Фанфари.v2.mp3')).toBe('Фанфари.v2');
    expect(nameOf('.wav')).toBe('.wav');
  });
});
