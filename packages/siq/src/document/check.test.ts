import { describe, expect, it } from 'vitest';
import { checkPack } from './check.ts';
import { parseXml } from './xmlTree.ts';

function pack(questions: string, extra = '', attributes = ''): string {
  return `<package name="P" version="5"${attributes}><rounds><round name="R"><themes><theme name="T"><questions>${questions}</questions></theme></themes></round>${extra}</rounds></package>`;
}

const ASKS =
  '<params><param name="question" type="content"><item>Q</item></param></params><right><answer>A</answer></right>';

describe('checkPack', () => {
  it('finds nothing wrong with a sound pack', () => {
    const document = parseXml(pack(`<question price="100">${ASKS}</question>`));

    expect(checkPack(document, [])).toEqual([]);
  });

  it('names a file a question uses that the pack hasn’t got, at that question', () => {
    const document = parseXml(
      pack(
        '<question price="100"><params><param name="question" type="content"><item type="image" isRef="True">boat.png</item></param></params><right><answer>A</answer></right></question>',
      ),
    );

    expect(checkPack(document, [])).toEqual([
      { kind: 'missingFile', path: [0, 0, 0], detail: 'Images/boat.png' },
    ]);
  });

  it('names links, and a question with nothing to ask or no right answer', () => {
    const document = parseXml(
      pack(
        '<question price="100"><params><param name="question" type="content"><item type="image">https://example.com/a.png</item></param></params><right><answer>A</answer></right></question>' +
          '<question price="200"><params><param name="question" type="content"><item /></param></params><right><answer>A</answer></right></question>' +
          '<question price="300"><params><param name="question" type="content"><item>Q</item></param></params><right><answer /></right></question>',
      ),
    );

    expect(checkPack(document, [])).toEqual([
      { kind: 'externalLink', path: [0, 0, 0], detail: 'https://example.com/a.png' },
      { kind: 'nothingToAsk', path: [0, 0, 1], detail: '' },
      { kind: 'noRightAnswer', path: [0, 0, 2], detail: '' },
    ]);
  });

  it('asks nothing of a module cell, whose module asks and answers', () => {
    const document = parseXml(
      pack(
        '<question price="100" svoyak:module="speed-round@0.1.0"><svoyak:content>{}</svoyak:content></question>',
        '',
        ' xmlns:svoyak="https://github.com/Sailarn/S.V.O.Y.A.K."',
      ),
    );

    expect(checkPack(document, [])).toEqual([]);
  });

  it('takes an answer shown on screen as an answer', () => {
    const document = parseXml(
      pack(
        '<question price="100"><params><param name="question" type="content"><item>Q</item></param><param name="answer" type="content"><item>Shown</item></param></params><right><answer /></right></question>',
      ),
    );

    expect(checkPack(document, [])).toEqual([]);
  });

  it('finds a file the way the game does, whatever its letters’ case', () => {
    const document = parseXml(
      pack(
        '<question price="100"><params><param name="question" type="content"><item type="image" isRef="True">Boat.PNG</item></param></params><right><answer>A</answer></right></question>',
      ),
    );

    expect(checkPack(document, [{ path: 'Images/boat.png', size: 10 }])).toEqual([]);
  });

  it('names a type that doesn’t fit the final round', () => {
    const document = parseXml(
      pack(
        `<question price="100">${ASKS}</question>`,
        `<round name="F" type="final"><themes><theme name="T"><questions><question price="0" type="stake">${ASKS}</question></questions></theme></themes></round>`,
      ),
    );

    expect(checkPack(document, [])).toEqual([
      { kind: 'misplacedType', path: [1, 0, 0], detail: 'stake' },
    ]);
  });

  it('names unused and oversized files, and a missing logo', () => {
    const document = parseXml(
      pack(`<question price="100">${ASKS}</question>`, '', ' logo="@logo.png"'),
    );

    const warnings = checkPack(document, [
      { path: 'Images/unused.png', size: 10 },
      { path: 'Video/huge.mp4', size: 50 * 1024 * 1024 },
    ]);

    expect(warnings).toEqual([
      { kind: 'missingLogo', path: [], detail: 'Images/logo.png' },
      { kind: 'unusedFile', path: null, detail: 'Images/unused.png' },
      { kind: 'unusedFile', path: null, detail: 'Video/huge.mp4' },
      { kind: 'largeFile', path: null, detail: 'Video/huge.mp4' },
    ]);
  });

  it('says a file over 50 MB is left out of the game, rather than only large', () => {
    const document = parseXml(pack(`<question price="100">${ASKS}</question>`));

    const warnings = checkPack(document, [{ path: 'Video/film.mp4', size: 50 * 1024 * 1024 + 1 }]);

    expect(warnings.filter((warning) => warning.kind !== 'unusedFile')).toEqual([
      { kind: 'leftOutFile', path: null, detail: 'Video/film.mp4' },
    ]);
  });

  it('warns of a video above 1080p and a picture over 2560 px, either way round', () => {
    const document = parseXml(pack(`<question price="100">${ASKS}</question>`));
    const file = (path: string, width: number, height: number) => ({
      path,
      size: 10,
      pixels: { width, height },
    });

    const warnings = checkPack(document, [
      file('Video/wide.mp4', 3840, 2160),
      file('Video/tall.mp4', 1080, 1920),
      file('Video/upright4k.mp4', 1440, 2560),
      file('Images/big.jpg', 2561, 100),
      file('Images/fine.jpg', 2560, 2560),
    ]);

    expect(warnings.filter((warning) => warning.kind !== 'unusedFile')).toEqual([
      { kind: 'largeVideo', path: null, detail: 'Video/wide.mp4' },
      { kind: 'largeVideo', path: null, detail: 'Video/upright4k.mp4' },
      { kind: 'largePicture', path: null, detail: 'Images/big.jpg' },
    ]);
  });
});
