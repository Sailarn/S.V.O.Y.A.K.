import { parsePackage } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import { roundMediaUrls } from '@/lib/preloadRound.ts';
import { mediaUrl } from '@/net/packs.ts';

const pack = parsePackage(SAMPLE_PACK_XML);
const PACK_ID = 'a'.repeat(64);

describe('roundMediaUrls', () => {
  it("lists every file the round's questions and answers show, once each", () => {
    const urls = roundMediaUrls(pack, PACK_ID, 0);

    expect(urls).toContain(mediaUrl(PACK_ID, 'Images/i (1).jpg'));
    expect(urls).toContain(mediaUrl(PACK_ID, 'Audio/theme.mp3'));
    expect(urls).toContain(mediaUrl(PACK_ID, 'Video/відповідь.mp4'));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('leaves out text and links the pack never pulled in', () => {
    const urls = roundMediaUrls(pack, PACK_ID, 0);

    expect(urls.every((url) => url.startsWith(`/api/packs/${PACK_ID}/media/`))).toBe(true);
  });

  it('is empty for a round the pack does not have', () => {
    expect(roundMediaUrls(pack, PACK_ID, 9)).toEqual([]);
  });
});
