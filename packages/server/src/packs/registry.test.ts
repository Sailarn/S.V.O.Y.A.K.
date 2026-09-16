import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packPath, packSummaryPath, packsDir } from '../storage/paths.ts';
import { expireMedia, MEDIA_TTL_MS, markUsed, matchUpload, storedPack } from './registry.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-registry-'));
const NOW = Date.UTC(2026, 0, 30);

function store(packId: string, overrides: Record<string, unknown> = {}): void {
  writeFileSync(
    packSummaryPath(packId),
    JSON.stringify({
      packId,
      sourceId: `source-${packId}`,
      fingerprint: `print-${packId}`,
      fileName: `${packId}.siq`,
      bytes: 10,
      summary: { name: packId, rounds: [] },
      report: { missing: [], unused: [], external: [], oversize: [], fetched: [], failed: [] },
      storedAt: NOW,
      lastUsedAt: NOW,
      ...overrides,
    }),
  );
  writeFileSync(packPath(packId), 'archive');
}

beforeAll(() => {
  process.env.SVOYAK_DATA_DIR = workspace;
});

beforeEach(() => {
  rmSync(packsDir(), { recursive: true, force: true });
  mkdirSync(packsDir(), { recursive: true });
});

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe('matchUpload', () => {
  it('recognises the same file by its bytes', () => {
    store('aaa');

    expect(matchUpload('source-aaa')).toMatchObject({ how: 'file', pack: { packId: 'aaa' } });
  });

  it('recognises the same questions in a different file', () => {
    store('aaa');

    const match = matchUpload('some other upload', 'print-aaa');

    expect(match).toMatchObject({ how: 'questions', pack: { packId: 'aaa' } });
  });

  it('prefers the file over the questions when both would match', () => {
    store('aaa');

    expect(matchUpload('source-aaa', 'print-aaa')?.how).toBe('file');
  });

  it('knows nothing about a pack it has never seen', () => {
    store('aaa');

    expect(matchUpload('stranger', 'unknown')).toBeNull();
  });

  it('does not offer a pack whose media has expired', () => {
    store('aaa', { mediaExpiredAt: NOW });

    expect(matchUpload('source-aaa')).toBeNull();
  });
});

describe('expiring media', () => {
  it('takes the archive from a pack nobody has used in a fortnight', () => {
    store('aaa');

    const expired = expireMedia(new Set(), NOW + MEDIA_TTL_MS + 1);

    expect(expired).toEqual(['aaa']);
    expect(existsSync(packPath('aaa'))).toBe(false);
    expect(storedPack('aaa')).toMatchObject({ fileName: 'aaa.siq' });
  });

  it('keeps a pack a game still points at, however old it is', () => {
    store('aaa');

    const expired = expireMedia(new Set(['aaa']), NOW + MEDIA_TTL_MS * 10);

    expect(expired).toEqual([]);
    expect(existsSync(packPath('aaa'))).toBe(true);
  });

  it('keeps a pack used inside the fortnight', () => {
    store('aaa');

    expect(expireMedia(new Set(), NOW + MEDIA_TTL_MS - 1)).toEqual([]);
  });

  it('starts the fortnight again each time a game points at the pack', () => {
    store('aaa');
    markUsed('aaa', NOW + MEDIA_TTL_MS);

    expect(expireMedia(new Set(), NOW + MEDIA_TTL_MS + 1)).toEqual([]);
  });

  it('leaves an already expired pack alone', () => {
    store('aaa', { mediaExpiredAt: NOW });

    expect(expireMedia(new Set(), NOW + MEDIA_TTL_MS * 10)).toEqual([]);
  });
});
