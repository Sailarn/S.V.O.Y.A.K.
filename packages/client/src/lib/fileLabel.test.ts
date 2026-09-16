import { describe, expect, it } from 'vitest';
import { fileLabel } from '@/lib/fileLabel';

describe('fileLabel', () => {
  it('drops the folder and unescapes the name', () => {
    expect(fileLabel('Images/i%20(99).jpg')).toBe('i (99).jpg');
    expect(fileLabel('Video/%D1%96.mp4')).toBe('і.mp4');
  });

  it('shortens a long name in the middle, keeping the extension', () => {
    const label = fileLabel('Images/рпатбвлдьимврпбьтчсмиапвртбьлдж.png', 20);

    expect(label).toHaveLength(20);
    expect(label).toContain('…');
    expect(label.endsWith('.png')).toBe(true);
  });

  it('leaves a short name alone', () => {
    expect(fileLabel('Audio/theme.mp3')).toBe('theme.mp3');
  });

  it('shows the raw name when it cannot be unescaped', () => {
    expect(fileLabel('Images/100%.jpg')).toBe('100%.jpg');
  });
});
