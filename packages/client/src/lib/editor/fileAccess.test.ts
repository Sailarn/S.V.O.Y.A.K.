import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canEditFiles,
  type PackHandle,
  PermissionDeniedError,
  writePack,
} from '@/lib/editor/fileAccess';

/** A handle as Chrome gives one, writing into `written`. */
function handleWith(permission: PermissionState, granted: PermissionState) {
  const written: Blob[] = [];
  const handle: PackHandle = {
    kind: 'file',
    name: 'pack.siq',
    isSameEntry: async (other) => other === handle,
    getFile: async () => new File([], 'pack.siq'),
    createWritable: async () => ({
      write: async (data: Blob) => {
        written.push(data);
      },
      close: async () => undefined,
    }),
    queryPermission: async () => permission,
    requestPermission: async () => granted,
  };
  return { handle, written };
}

describe('canEditFiles', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is false where the file pickers are missing', () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { storage: { getDirectory: () => undefined } });

    expect(canEditFiles()).toBe(false);
  });

  it('is true with the pickers and private storage', () => {
    vi.stubGlobal('window', {
      showOpenFilePicker: () => undefined,
      showSaveFilePicker: () => undefined,
    });
    vi.stubGlobal('navigator', { storage: { getDirectory: () => undefined } });

    expect(canEditFiles()).toBe(true);
  });
});

describe('writePack', () => {
  it('writes when permission is already there', async () => {
    const { handle, written } = handleWith('granted', 'denied');

    await writePack(handle, new Blob(['pack']));

    expect(written).toHaveLength(1);
  });

  it('asks for permission, and writes once it is given', async () => {
    const { handle, written } = handleWith('prompt', 'granted');

    await writePack(handle, new Blob(['pack']));

    expect(written).toHaveLength(1);
  });

  it('refuses, writing nothing, when permission is not given', async () => {
    const { handle, written } = handleWith('prompt', 'denied');

    await expect(writePack(handle, new Blob(['pack']))).rejects.toThrow(PermissionDeniedError);
    expect(written).toHaveLength(0);
  });
});
