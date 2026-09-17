import type { ContentItem } from '@svoyak/siq';
import { describe, expect, it } from 'vitest';
import { mediaUrl, packEntryOf } from './packs.ts';

function item(overrides: Partial<ContentItem>): ContentItem {
  return {
    kind: 'text',
    value: '',
    source: 'inline',
    placement: 'screen',
    waitForFinish: true,
    ...overrides,
  };
}

describe('packEntryOf', () => {
  it('puts an image under Images, an audio file under Audio, a video under Video', () => {
    expect(packEntryOf(item({ kind: 'image', value: 'still.jpg', source: 'pack' }))).toBe(
      'Images/still.jpg',
    );
    expect(packEntryOf(item({ kind: 'audio', value: 'theme.mp3', source: 'pack' }))).toBe(
      'Audio/theme.mp3',
    );
    expect(packEntryOf(item({ kind: 'video', value: 'clip.mp4', source: 'pack' }))).toBe(
      'Video/clip.mp4',
    );
  });

  it('is null for text — there is no file to fetch', () => {
    expect(packEntryOf(item({ kind: 'text', value: 'Which film?', source: 'inline' }))).toBeNull();
  });

  it('is null for a link the pack never pulled in', () => {
    expect(
      packEntryOf(item({ kind: 'image', value: 'https://example.com/x.jpg', source: 'url' })),
    ).toBeNull();
  });
});

describe('mediaUrl', () => {
  it('escapes each path segment without touching the slashes between them', () => {
    expect(mediaUrl('abc123', 'Images/i (1).jpg')).toBe(
      '/api/packs/abc123/media/Images/i%20(1).jpg',
    );
  });
});
