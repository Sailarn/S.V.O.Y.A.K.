import { describe, expect, it } from 'vitest';
import { detailsOfFileName, detailsOfTags } from '@/lib/media/songDetails';

/** A frame's size as ID3v2.4 writes it: seven bits to a byte. */
function synchsafe(size: number): number[] {
  return [(size >> 21) & 0x7f, (size >> 14) & 0x7f, (size >> 7) & 0x7f, size & 0x7f];
}

/** A plain 32-bit size, as ID3v2.3 writes a frame's. */
function plain(size: number): number[] {
  return [(size >> 24) & 0xff, (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff];
}

function frame(id: string, body: number[], version: 3 | 4): number[] {
  const size = version === 4 ? synchsafe(body.length) : plain(body.length);
  return [...[...id].map((letter) => letter.charCodeAt(0)), ...size, 0, 0, ...body];
}

function utf8(text: string): number[] {
  return [3, ...new TextEncoder().encode(text)];
}

function utf16(text: string): number[] {
  const units = [...text].flatMap((letter) => {
    const code = letter.charCodeAt(0);
    return [code & 0xff, code >> 8];
  });
  return [1, 0xff, 0xfe, ...units, 0, 0];
}

function tagged(frames: number[], version: 3 | 4): Uint8Array {
  const header = [0x49, 0x44, 0x33, version, 0, 0, ...synchsafe(frames.length)];
  return new Uint8Array([...header, ...frames, 0xff, 0xfb]);
}

describe('detailsOfTags', () => {
  it('reads the artist and the title of an ID3v2.4 tag in UTF-8', () => {
    const bytes = tagged(
      [...frame('TPE1', utf8('Океан Ельзи'), 4), ...frame('TIT2', utf8('Обійми'), 4)],
      4,
    );

    expect(detailsOfTags(bytes)).toEqual({ artist: 'Океан Ельзи', title: 'Обійми' });
  });

  it('reads an ID3v2.3 tag in UTF-16', () => {
    const bytes = tagged(
      [...frame('TIT2', utf16('Zombie'), 3), ...frame('TPE1', utf16('The Cranberries'), 3)],
      3,
    );

    expect(detailsOfTags(bytes)).toEqual({ artist: 'The Cranberries', title: 'Zombie' });
  });

  it('gives nothing for a file with no tag', () => {
    expect(detailsOfTags(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toEqual({});
  });

  it('gives what a cut-short tag still holds, and nothing past its end', () => {
    const whole = tagged(
      [...frame('TPE1', utf8('Joji'), 4), ...frame('TIT2', utf8('Glimpse'), 4)],
      4,
    );

    const cut = whole.slice(0, 10 + 10 + 5 + 4);

    expect(detailsOfTags(cut)).toEqual({ artist: 'Joji' });
  });
});

describe('detailsOfFileName', () => {
  it('splits «Artist - Title» and drops the extension', () => {
    expect(detailsOfFileName('Doja Cat - Say So.mp3')).toEqual({
      artist: 'Doja Cat',
      title: 'Say So',
    });
  });

  it('drops a track number in front, and reads underscores as spaces', () => {
    expect(detailsOfFileName('07._Joji_–_Glimpse_of_Us.mp3')).toEqual({
      artist: 'Joji',
      title: 'Glimpse of Us',
    });
  });

  it('drops what a download left on the name: a channel in square brackets, a site', () => {
    const name =
      'Joji - Сяйво Нас (Glimpse Of Us - Ukrainian Cover) [UkrTrashDub] (mp3cut.net).mp3';

    expect(detailsOfFileName(name)).toEqual({
      artist: 'Joji',
      title: 'Сяйво Нас (Glimpse Of Us - Ukrainian Cover)',
    });
  });

  it('gives nothing for a name that is not «Artist - Title»', () => {
    expect(detailsOfFileName('534bf0b377fd335a.mp3')).toEqual({});
  });
});
