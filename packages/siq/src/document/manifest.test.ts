import { describe, expect, it } from 'vitest';
import { EVERYTHING_XML } from './fixtures/everything.ts';
import {
  entryNameOf,
  manifestOf,
  mediaPath,
  mediaUses,
  pathOfEntry,
  usedMedia,
  usedMediaIn,
  withManifest,
  withRenamedMedia,
} from './manifest.ts';
import { itemAt } from './structure.ts';
import { parseXml, serializeXml } from './xmlTree.ts';

describe('manifestOf', () => {
  it('reads every listed file with its hash', () => {
    expect(manifestOf(parseXml(EVERYTHING_XML))).toEqual(
      new Map([
        ['Images/picture.png', 'AA11'],
        ['Audio/sound.mp3', 'BB22'],
      ]),
    );
  });

  it('is null for a pack without the list', () => {
    expect(manifestOf(parseXml('<package name="P" version="5" />'))).toBeNull();
  });
});

describe('withManifest', () => {
  it('lists the files given, in SIGame’s order, and nothing else', () => {
    const document = parseXml(EVERYTHING_XML);

    const listed = withManifest(
      document,
      new Map([
        ['Video/clip.mp4', 'CC33'],
        ['Images/picture.png', 'AA11'],
      ]),
    );

    expect(manifestOf(listed)).toEqual(
      new Map([
        ['Images/picture.png', 'AA11'],
        ['Video/clip.mp4', 'CC33'],
      ]),
    );
    expect(serializeXml(listed)).not.toContain('name="Audio/sound.mp3"');
  });
});

describe('names', () => {
  it('puts a file in its kind’s folder', () => {
    expect(mediaPath('image', 'boat.png')).toBe('Images/boat.png');
  });

  it('escapes an entry name as SIGame does, and reads it back', () => {
    const entry = entryNameOf('Images/моя картинка (1).png');

    expect(entry).toBe(
      'Images/%D0%BC%D0%BE%D1%8F%20%D0%BA%D0%B0%D1%80%D1%82%D0%B8%D0%BD%D0%BA%D0%B0%20(1).png',
    );
    expect(pathOfEntry(entry)).toBe('Images/моя картинка (1).png');
  });

  it('reads an unescaped entry name as it is', () => {
    expect(pathOfEntry('Images/100%.png')).toBe('Images/100%.png');
  });
});

describe('usedMedia', () => {
  it('names every file the pack’s content and logo use', () => {
    expect(usedMedia(parseXml(EVERYTHING_XML))).toEqual(
      new Set(['Images/logo.png', 'Images/picture.png', 'Audio/sound.mp3', 'Images/answer.png']),
    );
  });
});

describe('a piece’s media', () => {
  it('names the audio a module cell’s form chose, and nothing else it holds', () => {
    const xml =
      '<package name="P" version="5" xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K."><rounds><round name="R"><themes><theme name="T"><questions>' +
      '<question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{"questions":[{"text":"Столиця?","answer":"Лісабон"}]}</svoyak:content><svoyak:settings>{"music":"set.mp3","who":"picker"}</svoyak:settings></question>' +
      '</questions></theme></themes></round></rounds></package>';

    expect(usedMedia(parseXml(xml))).toEqual(new Set(['Audio/set.mp3']));
  });

  it('names the files one question uses', () => {
    const question = itemAt(parseXml(EVERYTHING_XML), [0, 0, 0]);
    if (!question) throw new Error('no question');

    expect(usedMediaIn(question)).toEqual(
      new Set(['Images/picture.png', 'Audio/sound.mp3', 'Images/answer.png']),
    );
  });

  it('follows a file’s new name, leaving the rest alone', () => {
    const question = itemAt(parseXml(EVERYTHING_XML), [0, 0, 0]);
    if (!question) throw new Error('no question');

    const renamed = withRenamedMedia(
      question,
      new Map([['Images/picture.png', 'Images/picture (2).png']]),
    );

    expect(usedMediaIn(renamed)).toEqual(
      new Set(['Images/picture (2).png', 'Audio/sound.mp3', 'Images/answer.png']),
    );
  });
});

describe('mediaUses', () => {
  it('counts how many times each file is used', () => {
    const document = parseXml(
      '<package name="P" version="5"><rounds><round name="R"><themes><theme name="T"><questions>' +
        '<question price="1"><params><param name="question" type="content"><item type="image" isRef="True">a.png</item></param></params></question>' +
        '<question price="2"><params><param name="question" type="content"><item type="image" isRef="True">a.png</item><item type="audio" isRef="True">b.mp3</item></param></params></question>' +
        '</questions></theme></themes></round></rounds></package>',
    );

    expect(mediaUses(document)).toEqual(
      new Map([
        ['Images/a.png', 2],
        ['Audio/b.mp3', 1],
      ]),
    );
  });
});
