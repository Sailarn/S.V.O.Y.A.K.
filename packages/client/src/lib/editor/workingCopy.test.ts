import { describe, expect, it } from 'vitest';
import { memoryDirectory } from '@/lib/editor/memoryDirectory';
import { listCopies, resumeWorkingCopy, startWorkingCopy } from '@/lib/editor/workingCopy';

const PACK = new Blob(['the pack']);

describe('startWorkingCopy', () => {
  it('copies the pack into private storage and lists it', async () => {
    const root = memoryDirectory();

    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');

    expect(await (await copy.archive()).text()).toBe('the pack');
    expect(await listCopies(root)).toEqual([
      { id: copy.id, fileName: 'Pack.siq', archive: 'pack-1.siq', draftSavedAt: null },
    ]);
  });
});

describe('a working copy', () => {
  it('replaces its archive with a saved one', async () => {
    const root = memoryDirectory();
    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');

    const archive = await copy.replaceArchive(new Blob(['saved pack']));

    expect(await archive.text()).toBe('saved pack');
    expect(await (await copy.archive()).text()).toBe('saved pack');
    expect((await listCopies(root))[0]?.archive).toBe('pack-2.siq');
  });

  it('keeps a draft, says when, and clears it', async () => {
    const root = memoryDirectory();
    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');

    await copy.saveDraft('<package name="Draft" />');
    const kept = await copy.readDraft();
    const listed = (await listCopies(root))[0]?.draftSavedAt;
    await copy.clearDraft();

    expect(kept).toBe('<package name="Draft" />');
    expect(listed).toBeTypeOf('number');
    expect(await copy.readDraft()).toBeNull();
    expect((await listCopies(root))[0]?.draftSavedAt).toBeNull();
  });

  it('is gone, files and all, once discarded', async () => {
    const root = memoryDirectory();
    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');

    await copy.discard();

    expect(await listCopies(root)).toEqual([]);
    await expect(resumeWorkingCopy(root, copy.id)).rejects.toThrow();
  });

  it('can be resumed by its id, draft included', async () => {
    const root = memoryDirectory();
    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');
    await copy.saveDraft('<package name="Draft" />');

    const resumed = await resumeWorkingCopy(root, copy.id);

    expect(await (await resumed.archive()).text()).toBe('the pack');
    expect(await resumed.readDraft()).toBe('<package name="Draft" />');
  });

  it('keeps several copies apart', async () => {
    const root = memoryDirectory();
    const first = await startWorkingCopy(root, new Blob(['one']), 'One.siq');
    const second = await startWorkingCopy(root, new Blob(['two']), 'Two.siq');

    await Promise.all([first.saveDraft('1'), second.saveDraft('2')]);

    expect((await listCopies(root)).map((record) => record.fileName)).toEqual([
      'One.siq',
      'Two.siq',
    ]);
    expect(await first.readDraft()).toBe('1');
    expect(await second.readDraft()).toBe('2');
  });
});

describe('files added to a working copy', () => {
  it('keeps them by their path, survives a resume, and clears them', async () => {
    const root = memoryDirectory();
    const copy = await startWorkingCopy(root, PACK, 'Pack.siq');

    await copy.addFile('Images/моя картинка.png', new Blob(['picture']));
    await copy.addFile('Audio/tune.mp3', new Blob(['tune']));
    const resumed = await resumeWorkingCopy(root, copy.id);
    const kept = await resumed.addedFiles();
    await resumed.clearAddedFiles();

    expect([...kept.keys()].sort()).toEqual(['Audio/tune.mp3', 'Images/моя картинка.png']);
    expect(await kept.get('Audio/tune.mp3')?.text()).toBe('tune');
    expect((await copy.addedFiles()).size).toBe(0);
  });
});
