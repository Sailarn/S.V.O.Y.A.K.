import {
  contentItemsAt,
  itemAt,
  itemView,
  normalizationNeeds,
  parseXml,
  type XmlDocument,
} from '@svoyak/siq/document';
import { describe, expect, it } from 'vitest';
import type { MediaHelper } from '@/lib/editor/mediaHelper';
import { type NormalizeServices, runNormalize } from '@/lib/editor/normalize';

function packWith(items: string): XmlDocument {
  return parseXml(
    `<package name="P" version="5"><rounds><round name="R"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content">${items}</param></params><right><answer>A</answer></right></question></questions></theme></themes></round></rounds></package>`,
  );
}

function shown(document: XmlDocument): string[] {
  const question = itemAt(document, [0, 0, 0]);
  return question
    ? contentItemsAt(question, ['question']).map((item) => {
        const view = itemView(item);
        return `${view.kind}:${view.value}:${view.inPack ? 'pack' : 'link'}`;
      })
    : [];
}

function services(
  overrides: Partial<NormalizeServices> = {},
): NormalizeServices & { added: string[] } {
  const added: string[] = [];
  const helper: MediaHelper = {
    abilities: async () => ({ ffmpeg: true }),
    download: async () => new Blob(['downloaded'], { type: 'image/png' }),
    convert: async () => new Blob(['mp3']),
  };
  return {
    added,
    helper,
    canConvert: true,
    shrink: async () => null,
    file: async () => new Blob(['original file bytes']),
    add: async (_kind, file) => {
      added.push(file.name);
      return file.name;
    },
    ...overrides,
  };
}

const never = new AbortController().signal;

describe('runNormalize', () => {
  it('makes a link the pack’s own file', async () => {
    const document = packWith('<item type="image">https://example.com/pics/boat.png?x=1</item>');
    const deps = services();

    const result = await runNormalize(
      document,
      normalizationNeeds(document, []),
      deps,
      () => undefined,
      never,
    );

    expect(result && shown(result.document)).toEqual(['image:boat.png:pack']);
    expect(deps.added).toEqual(['boat.png']);
  });

  it('shrinks a picture into another format under its new name, and the question follows', async () => {
    const document = packWith('<item type="image" isRef="True">shot.png</item>');
    const needs = normalizationNeeds(document, [{ path: 'Images/shot.png', size: 2_000_000 }]);
    const deps = services({
      shrink: async () => ({ picture: new Blob(['smaller']), extension: 'jpg' }),
    });

    const result = await runNormalize(document, needs, deps, () => undefined, never);

    expect(result && shown(result.document)).toEqual(['image:shot.jpg:pack']);
    expect(deps.added).toEqual(['shot.jpg']);
    expect(result?.removed).toEqual(['Images/shot.png']);
  });

  it('converts a file, follows its new name, and marks the old one for removal', async () => {
    const document = packWith('<item type="audio" isRef="True">tone.wav</item>');
    const needs = normalizationNeeds(document, [{ path: 'Audio/tone.wav', size: 100 }]);

    const result = await runNormalize(document, needs, services(), () => undefined, never);

    expect(result && shown(result.document)).toEqual(['audio:tone.mp3:pack']);
    expect(result?.removed).toEqual(['Audio/tone.wav']);
    expect(result?.steps[0]).toMatchObject({
      outcome: 'done',
      savedBytes: 'original file bytes'.length - 3,
    });
  });

  it('leaves an MP4 that already plays everywhere', async () => {
    const document = packWith('<item type="video" isRef="True">fine.mp4</item>');
    const needs = normalizationNeeds(document, [{ path: 'Video/fine.mp4', size: 100 }]);
    const deps = services({ helper: { ...services().helper, convert: async () => null } });

    const result = await runNormalize(document, needs, deps, () => undefined, never);

    expect(result?.document).toBe(document);
    expect(result?.steps.map((step) => step.outcome)).toEqual(['unchanged']);
  });

  it('skips conversions without ffmpeg, and still downloads', async () => {
    const document = packWith(
      '<item type="audio" isRef="True">tone.wav</item><item type="image">https://example.com/a.png</item>',
    );
    const needs = normalizationNeeds(document, [{ path: 'Audio/tone.wav', size: 100 }]);

    const result = await runNormalize(
      document,
      needs,
      services({ canConvert: false }),
      () => undefined,
      never,
    );

    expect(result?.steps.map((step) => step.outcome)).toEqual(['done', 'skipped']);
  });

  it('goes on past a failure, and says why it failed', async () => {
    const document = packWith(
      '<item type="image">https://example.com/a.png</item><item type="audio" isRef="True">tone.wav</item>',
    );
    const needs = normalizationNeeds(document, [{ path: 'Audio/tone.wav', size: 100 }]);
    const deps = services({
      helper: {
        ...services().helper,
        download: async () => Promise.reject(new Error('the server answered 404')),
      },
    });

    const result = await runNormalize(document, needs, deps, () => undefined, never);

    expect(result?.steps.map((step) => [step.outcome, step.reason])).toEqual([
      ['failed', 'the server answered 404'],
      ['done', ''],
    ]);
    expect(result && shown(result.document)).toEqual([
      'image:https://example.com/a.png:link',
      'audio:tone.mp3:pack',
    ]);
  });

  it('changes nothing when cancelled', async () => {
    const document = packWith('<item type="image">https://example.com/a.png</item>');
    const cancel = new AbortController();
    cancel.abort();

    const result = await runNormalize(
      document,
      normalizationNeeds(document, []),
      services(),
      () => undefined,
      cancel.signal,
    );

    expect(result).toBeNull();
  });

  it('reports its progress, need by need', async () => {
    const document = packWith(
      '<item type="image">https://example.com/a.png</item><item type="image">https://example.com/b.png</item>',
    );
    const seen: string[] = [];

    await runNormalize(
      document,
      normalizationNeeds(document, []),
      services(),
      (done, total) => seen.push(`${done}/${total}`),
      never,
    );

    expect(seen).toEqual(['0/2', '1/2', '2/2']);
  });
});
