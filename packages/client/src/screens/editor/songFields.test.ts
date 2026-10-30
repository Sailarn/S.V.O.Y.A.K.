import { describe, expect, it } from 'vitest';
import type { FormSchema } from '@/screens/editor/formSchema';
import { songProperty, withSong } from '@/screens/editor/songFields';

const SONG_CELL: FormSchema = {
  type: 'object',
  properties: {
    song: { type: 'string', format: 'pack-audio' },
    start: { type: 'number', format: 'pack-audio-start' },
    artist: { type: 'string', format: 'pack-audio-artist' },
    title: { type: 'string', format: 'pack-audio-title' },
  },
};

describe('songProperty', () => {
  it('finds the field that names the song', () => {
    expect(songProperty(SONG_CELL)).toBe('song');
  });

  it('finds none in a form without a song', () => {
    expect(songProperty({ type: 'object', properties: { text: { type: 'string' } } })).toBe(
      undefined,
    );
  });
});

describe('withSong', () => {
  it('plays another song from its top, its artist and title what the file tells', () => {
    const before = { song: 'a.mp3', start: 42.5, artist: 'Old', title: 'Old song' };

    const after = withSong(SONG_CELL, before, {
      name: 'b.mp3',
      details: { artist: 'Joji', title: 'Glimpse of Us' },
    });

    expect(after).toEqual({ song: 'b.mp3', start: 0, artist: 'Joji', title: 'Glimpse of Us' });
  });

  it('keeps what the file does not tell', () => {
    const before = { song: '', start: 0, artist: 'Typed', title: '' };

    const after = withSong(SONG_CELL, before, { name: 'b.mp3', details: { title: 'Say So' } });

    expect(after).toEqual({ song: 'b.mp3', start: 0, artist: 'Typed', title: 'Say So' });
  });
});
