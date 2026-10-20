import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoomLogs, roomLogDir, sweepRoomLogs } from './writer.ts';

const before = process.env.SVOYAK_DATA_DIR;

afterEach(() => {
  process.env.SVOYAK_DATA_DIR = before;
});

describe('createRoomLogs', () => {
  it('drops what it cannot write, quietly, rather than throw into the game', async () => {
    // A file where the data folder should be: nothing can be made under it.
    const blocked = join(mkdtempSync(join(tmpdir(), 'svoyak-diag-')), 'not-a-folder');
    writeFileSync(blocked, '');
    process.env.SVOYAK_DATA_DIR = blocked;
    const logs = createRoomLogs();

    logs.note('room', { kind: 'test' });

    await expect(logs.stop()).resolves.toBeUndefined();
  });

  it('drops a note it cannot put into words', async () => {
    const logs = createRoomLogs();
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    expect(() => logs.note('room', circular)).not.toThrow();
    await logs.stop();
  });
});

describe('sweepRoomLogs', () => {
  it('deletes the logs of rooms that are gone and keeps the rest', () => {
    process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-diag-'));
    mkdirSync(roomLogDir(), { recursive: true });
    writeFileSync(join(roomLogDir(), 'kept.jsonl'), '');
    writeFileSync(join(roomLogDir(), 'gone.jsonl'), '');

    sweepRoomLogs(new Set(['kept']));

    expect(readdirSync(roomLogDir())).toEqual(['kept.jsonl']);
  });
});
