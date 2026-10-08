import {
  type NewPackDetails,
  openSiq,
  outlineOf,
  parseXml,
  rootOf,
  serializeXml,
  withAttribute,
  withRoot,
  type XmlDocument,
} from '@svoyak/siq/document';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { PackHandle } from '@/lib/editor/fileAccess';
import { memoryDirectory } from '@/lib/editor/memoryDirectory';
import { listCopies, startWorkingCopy } from '@/lib/editor/workingCopy';
import { createEditorStore, type EditorServices, isDirty } from '@/state/editor';

function packBlob(name: string): Blob {
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="${name}" version="5"><rounds /></package>`;
  return new Blob([zipSync({ 'content.xml': strToU8(xml) })]);
}

/** A file on "disk": what it holds, and every pack written into it. */
function diskFile(name: string, content: Blob) {
  const written: Blob[] = [];
  const handle: PackHandle = {
    kind: 'file',
    name,
    isSameEntry: async (other) => other === handle,
    getFile: async () => new File([written.at(-1) ?? content], name),
    createWritable: async () => ({
      write: async (data: Blob) => {
        written.push(data);
      },
      close: async () => undefined,
    }),
  };
  return { handle, written };
}

function fakeServices(overrides: Partial<EditorServices> = {}) {
  const root = memoryDirectory();
  const remembered = new Map<string, PackHandle>();
  const held = new Set<string>();
  const services: EditorServices = {
    pickPacks: async () => [],
    pickSaveTarget: async () => null,
    writePack: async (handle, pack) => {
      const writable = await handle.createWritable();
      await writable.write(pack);
      await writable.close();
    },
    storage: async () => root,
    handles: {
      remember: async (id, handle) => {
        remembered.set(id, handle);
      },
      recall: async (id) => remembered.get(id) ?? null,
      forget: async (id) => {
        remembered.delete(id);
      },
    },
    sessions: {
      hold: (id) => {
        held.add(id);
        return () => held.delete(id);
      },
      held: async () => [...held],
    },
    ...overrides,
  };
  return { services, root, remembered, held };
}

function renamed(document: XmlDocument, name: string): XmlDocument {
  return withRoot(document, withAttribute(rootOf(document), 'name', name));
}

async function nameInside(pack: Blob): Promise<string | undefined> {
  const file = await openSiq(pack);
  return rootOf(file.document).attributes.find((attribute) => attribute.name === 'name')?.value;
}

describe('opening packs', () => {
  it('opens each picked pack in a tab of its own, the last one active', async () => {
    const first = diskFile('One.siq', packBlob('One'));
    const second = diskFile('Two.siq', packBlob('Two'));
    const { services } = fakeServices({ pickPacks: async () => [first.handle, second.handle] });
    const store = createEditorStore(services);

    await store.getState().open();

    const { packs, activeId } = store.getState();
    expect(packs.map((pack) => pack.fileName)).toEqual(['One.siq', 'Two.siq']);
    expect(activeId).toBe(packs[1]?.id);
    expect(packs.some(isDirty)).toBe(false);
  });

  it('selects the tab of a pack already open instead of opening it again', async () => {
    const file = diskFile('One.siq', packBlob('One'));
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);

    await store.getState().open();
    await store.getState().open();

    expect(store.getState().packs).toHaveLength(1);
  });

  it('says a file is not a pack, and keeps nothing of it', async () => {
    const file = diskFile('Notes.siq', new Blob(['just text']));
    const { services, root } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);

    await store.getState().open();

    expect(store.getState().error).toBe('notPack');
    expect(store.getState().packs).toEqual([]);
    expect(await listCopies(root)).toEqual([]);
  });
});

describe('editing', () => {
  it('marks a pack changed, and unchanged again once undone', async () => {
    const file = diskFile('One.siq', packBlob('One'));
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    store.getState().edit(pack.id, renamed(pack.history.present, 'Renamed'));
    const afterEdit = store.getState().packs[0];
    store.getState().undo(pack.id);
    const afterUndo = store.getState().packs[0];
    store.getState().redo(pack.id);

    expect(afterEdit && isDirty(afterEdit)).toBe(true);
    expect(afterUndo && isDirty(afterUndo)).toBe(false);
    expect(store.getState().packs[0] && isDirty(store.getState().packs[0] ?? pack)).toBe(true);
  });
});

describe('saving', () => {
  it('writes the edited pack into its file and is unchanged afterwards', async () => {
    const file = diskFile('One.siq', packBlob('One'));
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');
    store.getState().edit(pack.id, renamed(pack.history.present, 'Renamed'));

    const saved = await store.getState().save(pack.id);

    expect(saved).toBe(true);
    expect(await nameInside(file.written[0] ?? new Blob())).toBe('Renamed');
    expect(store.getState().packs.some(isDirty)).toBe(false);
  });

  it('saves as a new file, and keeps saving there', async () => {
    const original = diskFile('One.siq', packBlob('One'));
    const copy = diskFile('Copy.siq', new Blob());
    const { services } = fakeServices({
      pickPacks: async () => [original.handle],
      pickSaveTarget: async () => copy.handle,
    });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    await store.getState().saveAs(pack.id);
    store.getState().edit(pack.id, renamed(pack.history.present, 'Again'));
    await store.getState().save(pack.id);

    expect(original.written).toHaveLength(0);
    expect(copy.written).toHaveLength(2);
    expect(store.getState().packs[0]?.fileName).toBe('Copy.siq');
  });

  it('writes nothing when Save as is closed without a choice', async () => {
    const file = diskFile('One.siq', packBlob('One'));
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    expect(await store.getState().saveAs(pack.id)).toBe(false);
    expect(file.written).toHaveLength(0);
  });
});

describe('closing', () => {
  it('drops the tab and its working copy', async () => {
    const file = diskFile('One.siq', packBlob('One'));
    const { services, root, held } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    await store.getState().close(pack.id);

    expect(store.getState().packs).toEqual([]);
    expect(store.getState().activeId).toBeNull();
    expect(await listCopies(root)).toEqual([]);
    expect(held.size).toBe(0);
  });
});

describe('recovery', () => {
  it('offers unsaved changes a closed editor left, and brings them back', async () => {
    const { services, root } = fakeServices();
    const copy = await startWorkingCopy(root, packBlob('One'), 'One.siq');
    const document = (await openSiq(await copy.archive())).document;
    await copy.saveDraft(serializeXml(renamed(document, 'Unsaved')));
    const store = createEditorStore(services);

    await store.getState().start();
    const offered = store.getState().drafts.map((draft) => draft.fileName);
    await store.getState().restore(copy.id);

    const [pack] = store.getState().packs;
    expect(offered).toEqual(['One.siq']);
    expect(pack && isDirty(pack)).toBe(true);
    expect(pack && serializeXml(pack.history.present)).toContain('name="Unsaved"');
    expect(pack?.handle).toBeNull();
  });

  it('clears a leftover copy with nothing unsaved', async () => {
    const { services, root } = fakeServices();
    await startWorkingCopy(root, packBlob('One'), 'One.siq');
    const store = createEditorStore(services);

    await store.getState().start();

    expect(store.getState().drafts).toEqual([]);
    expect(await listCopies(root)).toEqual([]);
  });

  it('leaves alone a copy another live tab holds', async () => {
    const { services, root, held } = fakeServices();
    const copy = await startWorkingCopy(root, packBlob('One'), 'One.siq');
    held.add(copy.id);
    const store = createEditorStore(services);

    await store.getState().start();

    expect(store.getState().drafts).toEqual([]);
    expect(await listCopies(root)).toHaveLength(1);
  });

  it('discards a draft on request', async () => {
    const { services, root } = fakeServices();
    const copy = await startWorkingCopy(root, packBlob('One'), 'One.siq');
    await copy.saveDraft(serializeXml(parseXml('<package name="X" version="5" />')));
    const store = createEditorStore(services);
    await store.getState().start();

    await store.getState().discardDraft(copy.id);

    expect(store.getState().drafts).toEqual([]);
    expect(await listCopies(root)).toEqual([]);
  });
});

const NEW_PACK: NewPackDetails = {
  pack: 'Новий пак',
  round: (number) => `Раунд ${number}`,
  final: 'Фінал',
  author: 'Оксана',
  language: 'uk-UA',
  date: '09.10.2026',
  id: '00000000-0000-0000-0000-000000000009',
};

describe('a new pack', () => {
  it('opens in a tab of its own, unsaved, with no file yet', async () => {
    const { services } = fakeServices();
    const store = createEditorStore(services);

    await store.getState().create(NEW_PACK);

    const [pack] = store.getState().packs;
    expect(pack?.handle).toBeNull();
    expect(pack?.fileName).toBe('Новий пак.siq');
    expect(pack && isDirty(pack)).toBe(true);
    expect(pack && outlineOf(pack.history.present).rounds).toHaveLength(4);
    expect(store.getState().activeId).toBe(pack?.id);
  });

  it('asks where to save it the first time', async () => {
    const target = diskFile('Новий пак.siq', new Blob());
    const { services } = fakeServices({ pickSaveTarget: async () => target.handle });
    const store = createEditorStore(services);
    await store.getState().create(NEW_PACK);
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    await store.getState().save(pack.id);

    expect(await nameInside(target.written[0] ?? new Blob())).toBe('Новий пак');
    expect(store.getState().packs.some(isDirty)).toBe(false);
  });
});
