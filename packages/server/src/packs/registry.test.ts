import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packPath, packSummaryPath, packsDir } from '../storage/paths.ts';
import { expirePacks, markUsed, matchUpload, storedPack } from './registry.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-registry-'));
const NOW = Date.UTC(2026, 0, 30);
const DAY_MS = 24 * 60 * 60 * 1000;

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
});

describe('expiring packs', () => {
  it('deletes a pack nobody has used for a day, archive and record', () => {
    store('aaa');

    const expired = expirePacks(new Set(), NOW + DAY_MS);

    expect(expired).toEqual(['aaa']);
    expect(existsSync(packPath('aaa'))).toBe(false);
    expect(storedPack('aaa')).toBeNull();
  });

  it('keeps a pack a room still points at, however old it is', () => {
    store('aaa');

    const expired = expirePacks(new Set(['aaa']), NOW + DAY_MS * 10);

    expect(expired).toEqual([]);
    expect(existsSync(packPath('aaa'))).toBe(true);
  });

  it('keeps a pack used inside the day', () => {
    store('aaa');

    expect(expirePacks(new Set(), NOW + DAY_MS - 1)).toEqual([]);
  });

  it('starts the day again each time a room points at the pack', () => {
    store('aaa');
    markUsed('aaa', NOW + DAY_MS);

    expect(expirePacks(new Set(), NOW + DAY_MS + 1)).toEqual([]);
  });

  it('takes its day from the server setting', () => {
    store('aaa');
    process.env.SVOYAK_PACK_TTL_HOURS = '1';

    const expired = expirePacks(new Set(), NOW + DAY_MS / 24);
    delete process.env.SVOYAK_PACK_TTL_HOURS;

    expect(expired).toEqual(['aaa']);
  });

  it('forgets an expired pack, so the same file uploaded again is new', () => {
    store('aaa');

    expirePacks(new Set(), NOW + DAY_MS);

    expect(matchUpload('source-aaa')).toBeNull();
  });
});
