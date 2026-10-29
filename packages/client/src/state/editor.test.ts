import {
  insertContentItem,
  manifestOf,
  type NewPackDetails,
  newMediaItem,
  openSiq,
  outlineOf,
  parseXml,
  readZipIndex,
  rootOf,
  serializeXml,
  updateItem,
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

/** A pack whose first question can take a picture; `listed` gives it SIGame's file list. */
function packWithQuestion(listed: boolean): Blob {
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="Media" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content"><item>Look</item></param></params><right><answer>A</answer></right></question></questions></theme></themes></round></rounds>${listed ? '<files></files>' : ''}</package>`;
  return new Blob([zipSync({ 'content.xml': strToU8(xml) })]);
}

async function openedWith(pack: Blob) {
  const file = diskFile('Media.siq', pack);
  const { services } = fakeServices({ pickPacks: async () => [file.handle] });
  const store = createEditorStore(services);
  await store.getState().open();
  const [opened] = store.getState().packs;
  if (!opened) throw new Error('no pack');
  return { store, file, id: opened.id };
}

function picture(name: string, bytes: string): File {
  return new File([bytes], name, { type: 'image/png' });
}

describe('media files', () => {
  it('adds a file, and the same bytes again are that file', async () => {
    const { store, id } = await openedWith(packWithQuestion(false));

    const first = await store.getState().addMedia(id, 'image', picture('boat.png', 'boat'));
    const again = await store.getState().addMedia(id, 'image', picture('copy.png', 'boat'));

    expect([first, again]).toEqual(['boat.png', 'boat.png']);
    expect([...(store.getState().packs[0]?.added.keys() ?? [])]).toEqual(['Images/boat.png']);
  });

  it('gives a different file under a taken name a number', async () => {
    const { store, id } = await openedWith(packWithQuestion(false));

    await store.getState().addMedia(id, 'image', picture('boat.png', 'boat'));
    const second = await store
      .getState()
      .addMedia(id, 'image', picture('boat.png', 'another boat'));

    expect(second).toBe('boat (2).png');
  });

  it('saves the files the pack uses, and leaves out the rest', async () => {
    const { store, file, id } = await openedWith(packWithQuestion(false));
    await store.getState().addMedia(id, 'image', picture('used.png', 'used'));
    await store.getState().addMedia(id, 'image', picture('unused.png', 'unused'));
    const pack = store.getState().packs[0];
    if (!pack) throw new Error('no pack');
    store.getState().edit(
      id,
      updateItem(pack.history.present, [0, 0, 0], (question) =>
        insertContentItem(question, ['question'], 1, newMediaItem('image', 'used.png')),
      ),
    );

    await store.getState().save(id);

    const names = (await readZipIndex(file.written[0] ?? new Blob())).map((entry) => entry.name);
    expect(names).toContain('Images/used.png');
    expect(names).not.toContain('Images/unused.png');
    expect(store.getState().packs[0]?.added.size).toBe(0);
  });

  it('lists a saved file with its hash when the pack keeps SIGame’s list', async () => {
    const { store, file, id } = await openedWith(packWithQuestion(true));
    await store.getState().addMedia(id, 'image', picture('boat.png', 'abc'));
    const pack = store.getState().packs[0];
    if (!pack) throw new Error('no pack');
    store.getState().edit(
      id,
      updateItem(pack.history.present, [0, 0, 0], (question) =>
        insertContentItem(question, ['question'], 1, newMediaItem('image', 'boat.png')),
      ),
    );

    await store.getState().save(id);

    const saved = await openSiq(file.written[0] ?? new Blob());
    expect(manifestOf(saved.document)).toEqual(
      new Map([
        ['Images/boat.png', 'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD'],
      ]),
    );
  });
});

/** A pack with one theme of questions; the first shows `boat.png` when `picture` is given,
 *  and the archive holds the files given. */
function packWithFiles(name: string, picture: boolean, files: Record<string, string>): Blob {
  const first = picture
    ? '<item>Look</item><item type="image" isRef="True">boat.png</item>'
    : '<item>Look</item>';
  const xml = `<?xml version="1.0" encoding="utf-8"?><package name="${name}" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content">${first}</param></params><right><answer>A</answer></right></question></questions></theme></themes></round></rounds></package>`;
  const entries = Object.fromEntries(
    Object.entries(files).map(([path, bytes]) => [path, strToU8(bytes)]),
  );
  return new Blob([zipSync({ 'content.xml': strToU8(xml), ...entries })]);
}

async function twoPacks(target: Blob) {
  const source = diskFile(
    'Source.siq',
    packWithFiles('Source', true, { 'Images/boat.png': 'boat' }),
  );
  const into = diskFile('Target.siq', target);
  const { services } = fakeServices({ pickPacks: async () => [source.handle, into.handle] });
  const store = createEditorStore(services);
  await store.getState().open();
  const [from, to] = store.getState().packs;
  if (!from || !to) throw new Error('two packs expected');
  return { store, into, from: from.id, to: to.id };
}

function questionCount(store: ReturnType<typeof createEditorStore>, index: number): number {
  const pack = store.getState().packs[index];
  return pack ? outlineOf(pack.history.present).total : -1;
}

/** A module's files, as a folder drop gives them: a manifest, a page, and `extra`. */
function moduleDrop(version: string, extra: Record<string, string>): Map<string, Uint8Array> {
  const manifest = {
    id: 'demo',
    version,
    api: 1,
    name: { uk: 'Демо', ru: 'Демо', en: 'Demo' },
    players: { min: 1 },
    content: { type: 'object' },
    settings: { type: 'object' },
    limits: { maxScore: 1 },
  };
  return new Map(
    Object.entries({
      'demo/module.json': JSON.stringify(manifest),
      'demo/index.html': '<main></main>',
      ...Object.fromEntries(Object.entries(extra).map(([path, text]) => [`demo/${path}`, text])),
    }).map(([path, text]) => [path, strToU8(text)]),
  );
}

describe('modules', () => {
  it('replaces the same version brought in again: one copy of each file, the old ones gone', async () => {
    const { store, file, id } = await openedWith(packWithQuestion(false));
    await store.getState().addModule(id, moduleDrop('1.0.0', { 'old.js': 'old' }));
    const pack = store.getState().packs[0];
    if (!pack) throw new Error('no pack');
    store.getState().edit(
      id,
      updateItem(pack.history.present, [0, 0, 0], (question) =>
        withAttribute(question, 'svoyak:module', 'demo@1.0.0'),
      ),
    );
    await store.getState().save(id);

    await store.getState().addModule(id, moduleDrop('1.0.0', { 'new.js': 'new' }));
    await store.getState().save(id);

    const names = (await readZipIndex(file.written.at(-1) ?? new Blob())).map(
      (entry) => entry.name,
    );
    expect(names.filter((name) => name.startsWith('modules/')).sort()).toEqual([
      'modules/demo@1.0.0/index.html',
      'modules/demo@1.0.0/module.json',
      'modules/demo@1.0.0/new.js',
    ]);
  });
});

describe('across packs', () => {
  it('copies a question with its picture into another pack', async () => {
    const { store, into, from, to } = await twoPacks(packWithFiles('Target', false, {}));
    store.getState().selectItem(from, [0, 0, 0]);
    await store.getState().copy(from);
    store.getState().selectItem(to, [0, 0]);

    await store.getState().paste(to);
    await store.getState().save(to);

    expect(questionCount(store, 1)).toBe(2);
    const names = (await readZipIndex(into.written[0] ?? new Blob())).map((entry) => entry.name);
    expect(names).toContain('Images/boat.png');
  });

  it('follows a new name when the target has a different file under the same one', async () => {
    const { store, from, to } = await twoPacks(
      packWithFiles('Target', false, { 'Images/boat.png': 'other boat' }),
    );
    store.getState().selectItem(from, [0, 0, 0]);
    await store.getState().copy(from);
    store.getState().selectItem(to, [0, 0, 0]);

    await store.getState().paste(to);

    const target = store.getState().packs[1];
    expect(target && serializeXml(target.history.present)).toContain('boat (2).png');
  });

  it('moves a question: it leaves one pack and lands in the other', async () => {
    const { store, from, to } = await twoPacks(packWithFiles('Target', false, {}));

    await store.getState().moveTo(from, [0, 0, 0], to, [0, 0, 0]);

    expect([questionCount(store, 0), questionCount(store, 1)]).toEqual([0, 2]);
  });

  it('pastes nothing where a piece has no place', async () => {
    const { store, from, to } = await twoPacks(packWithFiles('Target', false, {}));
    store.getState().selectItem(from, [0, 0, 0]);
    await store.getState().copy(from);
    store.getState().selectItem(to, null);

    await store.getState().paste(to);

    expect(questionCount(store, 1)).toBe(1);
  });
});

describe('removing unused files', () => {
  it('marks them, makes the pack unsaved, and leaves them out of the save', async () => {
    const file = diskFile(
      'Pack.siq',
      packWithFiles('Pack', true, { 'Images/boat.png': 'b', 'Images/old.png': 'o' }),
    );
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    store.getState().removeUnusedFiles(pack.id);
    const marked = store.getState().packs[0];
    await store.getState().save(pack.id);

    expect(marked && [...marked.removed]).toEqual(['Images/old.png']);
    expect(marked && isDirty(marked)).toBe(true);
    const names = (await readZipIndex(file.written[0] ?? new Blob())).map((entry) => entry.name);
    expect(names).toEqual(['content.xml', 'Images/boat.png']);
  });
});

describe('removing one file', () => {
  it('marks an unused file, and leaves a used one alone', async () => {
    const file = diskFile(
      'Pack.siq',
      packWithFiles('Pack', true, { 'Images/boat.png': 'b', 'Images/old.png': 'o' }),
    );
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');

    store.getState().removeFile(pack.id, 'Images/boat.png');
    store.getState().removeFile(pack.id, 'Images/old.png');

    expect([...(store.getState().packs[0]?.removed ?? [])]).toEqual(['Images/old.png']);
  });
});

describe('applying a normalized pack', () => {
  it('makes it one undo step, and marks the replaced files for removal', async () => {
    const file = diskFile('Pack.siq', packWithFiles('Pack', true, { 'Images/boat.png': 'b' }));
    const { services } = fakeServices({ pickPacks: async () => [file.handle] });
    const store = createEditorStore(services);
    await store.getState().open();
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');
    const normalized = renamed(pack.history.present, 'Normalized');

    store
      .getState()
      .applyNormalized(pack.id, { document: normalized, removed: ['Images/boat.png'], steps: [] });
    const applied = store.getState().packs[0];
    store.getState().undo(pack.id);

    expect(applied?.history.present).toBe(normalized);
    expect(applied && [...applied.removed]).toEqual(['Images/boat.png']);
    expect(store.getState().packs[0]?.history.present).toBe(pack.history.present);
  });
});

describe('moving inside one pack', () => {
  it('moves a question to another theme in one undo step, and keeps it selected there', async () => {
    const { services } = fakeServices();
    const store = createEditorStore(services);
    await store.getState().create(NEW_PACK);
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');
    const counts = () => {
      const outline = outlineOf(store.getState().packs[0]?.history.present ?? pack.history.present);
      return outline.rounds[0]?.themes.slice(0, 2).map((theme) => theme.questions.length);
    };

    await store.getState().moveTo(pack.id, [0, 0, 0], pack.id, [0, 1]);
    const after = counts();
    const selected = store.getState().packs[0]?.selected;
    store.getState().undo(pack.id);

    expect(after).toEqual([4, 6]);
    expect(selected).toEqual([0, 1, 5]);
    expect(counts()).toEqual([5, 5]);
  });
});

describe('reordering tabs', () => {
  it('puts a tab where another stood, from either side', async () => {
    const { services } = fakeServices();
    const store = createEditorStore(services);
    await store.getState().create(NEW_PACK);
    await store.getState().create(NEW_PACK);
    await store.getState().create(NEW_PACK);
    const [first, second, third] = store.getState().packs.map((pack) => pack.id);
    if (!first || !second || !third) throw new Error('no packs');
    const order = () => store.getState().packs.map((pack) => pack.id);

    store.getState().moveTab(first, 2);
    const rightwards = order();
    store.getState().moveTab(first, 0);

    expect(rightwards).toEqual([second, third, first]);
    expect(order()).toEqual([first, second, third]);
  });
});

describe('collapsing rounds', () => {
  it('folds a round and opens it again, and a jump into it opens it', async () => {
    const { services } = fakeServices();
    const store = createEditorStore(services);
    await store.getState().create(NEW_PACK);
    const [pack] = store.getState().packs;
    if (!pack) throw new Error('no pack');
    const collapsed = () => [...(store.getState().packs[0]?.collapsedRounds ?? [])];

    store.getState().toggleRound(pack.id, 1);
    store.getState().toggleRound(pack.id, 3);
    const folded = collapsed();
    store.getState().toggleRound(pack.id, 3);
    const unfolded = collapsed();
    store.getState().revealItem(pack.id, [1, 0, 0]);

    expect(folded).toEqual([1, 3]);
    expect(unfolded).toEqual([1]);
    expect(collapsed()).toEqual([]);
  });
});
