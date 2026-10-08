import { describe, expect, it } from 'vitest';
import { contentItemsAt, itemView } from './content.ts';
import { withRenamedMedia } from './manifest.ts';
import { normalizationNeeds, offerReasons, withLinkAsFile } from './normalize.ts';
import { itemAt } from './structure.ts';
import { parseXml } from './xmlTree.ts';

function question(items: string): string {
  return `<question price="100"><params><param name="question" type="content">${items}</param></params><right><answer>A</answer></right></question>`;
}

function pack(...questions: string[]) {
  return parseXml(
    `<package name="P" version="5"><rounds><round name="R"><themes><theme name="T"><questions>${questions.join('')}</questions></theme></themes></round></rounds></package>`,
  );
}

const MB = 1024 * 1024;

describe('normalizationNeeds', () => {
  it('downloads each link once, wherever it is used', () => {
    const document = pack(
      question('<item type="image">https://example.com/a.png</item>'),
      question('<item type="image">https://example.com/a.png</item>'),
    );

    expect(normalizationNeeds(document, [])).toEqual([
      {
        kind: 'download',
        url: 'https://example.com/a.png',
        mediaKind: 'image',
        places: [
          [0, 0, 0],
          [0, 0, 1],
        ],
      },
    ]);
  });

  it('converts used video, sound and odd pictures, and checks an MP4', () => {
    const document = pack(
      question(
        '<item type="video" isRef="True">clip.avi</item><item type="video" isRef="True">fine.mp4</item>' +
          '<item type="audio" isRef="True">tone.wav</item><item type="audio" isRef="True">song.mp3</item>' +
          '<item type="image" isRef="True">scan.tiff</item>',
      ),
    );
    const files = [
      'Video/clip.avi',
      'Video/fine.mp4',
      'Audio/tone.wav',
      'Audio/song.mp3',
      'Images/scan.tiff',
      'Video/unused.avi',
    ].map((path) => ({ path, size: 10 }));

    expect(normalizationNeeds(document, files)).toEqual([
      { kind: 'convert', path: 'Video/clip.avi', to: 'mp4', ifNeeded: false },
      { kind: 'convert', path: 'Video/fine.mp4', to: 'mp4', ifNeeded: true },
      { kind: 'convert', path: 'Audio/tone.wav', to: 'mp3', ifNeeded: false },
      { kind: 'convert', path: 'Images/scan.tiff', to: 'png', ifNeeded: false },
    ]);
  });

  it('shrinks a picture over SIGame’s 1 MB, and leaves a small one', () => {
    const document = pack(
      question(
        '<item type="image" isRef="True">big.jpg</item><item type="image" isRef="True">small.png</item>',
      ),
    );

    const needs = normalizationNeeds(document, [
      { path: 'Images/big.jpg', size: 3 * MB },
      { path: 'Images/small.png', size: 100 },
    ]);

    expect(needs).toEqual([{ kind: 'shrink', path: 'Images/big.jpg' }]);
  });
});

describe('offerReasons', () => {
  it('counts what makes opening the pack worth an offer, leaving MP4 checks out', () => {
    const document = pack(
      question(
        '<item type="image">https://example.com/a.png</item><item type="video" isRef="True">fine.mp4</item><item type="audio" isRef="True">tone.wav</item>',
      ),
    );

    const reasons = offerReasons(
      normalizationNeeds(document, [
        { path: 'Video/fine.mp4', size: 10 },
        { path: 'Audio/tone.wav', size: 10 },
      ]),
    );

    expect(reasons).toEqual({ links: 1, conversions: 1, largePictures: 0 });
  });
});

describe('withLinkAsFile', () => {
  it('makes a link the pack’s own file, keeping where and how long it plays', () => {
    const document = pack(
      question(
        '<item type="audio" placement="background" duration="00:00:05">https://example.com/song.mp3</item><item>Text</item>',
      ),
    );
    const linked = itemAt(document, [0, 0, 0]);
    if (!linked) throw new Error('no question');

    const owned = withLinkAsFile(linked, 'https://example.com/song.mp3', 'audio', 'song.mp3');

    expect(contentItemsAt(owned, ['question']).map(itemView)).toEqual([
      {
        kind: 'audio',
        value: 'song.mp3',
        inPack: true,
        placement: 'background',
        seconds: 5,
        waitForFinish: true,
      },
      {
        kind: 'text',
        value: 'Text',
        inPack: false,
        placement: 'screen',
        seconds: null,
        waitForFinish: true,
      },
    ]);
  });
});

describe('renaming, the game’s way', () => {
  it('follows a file whose reference differs only in letter case', () => {
    const document = pack(question('<item type="image" isRef="True">Boat.PNG</item>'));
    const named = itemAt(document, [0, 0, 0]);
    if (!named) throw new Error('no question');

    const renamed = withRenamedMedia(named, new Map([['Images/boat.png', 'Images/boat.jpg']]));

    expect(contentItemsAt(renamed, ['question']).map((item) => itemView(item).value)).toEqual([
      'boat.jpg',
    ]);
  });
});
