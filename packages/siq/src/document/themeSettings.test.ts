import { describe, expect, it } from 'vitest';
import { parsePackage } from '../parse.ts';
import { outlineOf } from './outline.ts';
import { itemAt } from './structure.ts';
import {
  isSequentialTheme,
  themeQuestionOf,
  withSequentialTheme,
  withThemeQuestion,
} from './themeSettings.ts';
import { parseXml, serializeXml, type XmlDocument } from './xmlTree.ts';

const PACK = `<package name="P" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <rounds>
    <round name="R1">
      <themes>
        <theme name="T1">
          <questions>
            <question price="100" />
          </questions>
        </theme>
        <theme name="T2" />
      </themes>
    </round>
  </rounds>
</package>`;

function themeOf(document: XmlDocument, index: number) {
  const theme = itemAt(document, [0, index]);
  if (!theme) throw new Error('no theme');
  return theme;
}

describe('a theme played in order', () => {
  it('is marked in our namespace, declared once on the pack, and the game reads it', () => {
    const document = parseXml(PACK);

    const marked = withSequentialTheme(withSequentialTheme(document, [0, 0], true), [0, 1], true);
    const xml = serializeXml(marked);

    expect(xml.match(/xmlns:svoyak="https:\/\/github.com\/Sailarn\/S.V.O.Y.A.K."/g)).toHaveLength(
      1,
    );
    expect(xml).toContain('<theme name="T1" svoyak:order="sequential">');
    expect(parsePackage(xml).rounds[0]?.themes.map((theme) => theme.sequential)).toEqual([
      true,
      true,
    ]);
  });

  it('loses the mark when switched off, and the rest stays as written', () => {
    const document = parseXml(PACK);

    const marked = withSequentialTheme(document, [0, 0], true);
    const unmarked = withSequentialTheme(marked, [0, 0], false);

    expect(isSequentialTheme(themeOf(marked, 0))).toBe(true);
    expect(isSequentialTheme(themeOf(unmarked, 0))).toBe(false);
    expect(serializeXml(unmarked)).toContain('<theme name="T1">');
  });

  it('leaves the pack as it is when nothing changes', () => {
    const document = parseXml(PACK);

    expect(withSequentialTheme(document, [0, 0], false)).toBe(document);
    expect(withSequentialTheme(document, [0, 5], true)).toBe(document);
  });

  it('shows in the outline', () => {
    const marked = withSequentialTheme(parseXml(PACK), [0, 1], true);

    expect(outlineOf(marked).rounds[0]?.themes.map((theme) => theme.sequential)).toEqual([
      false,
      true,
    ]);
  });
});

describe("a theme's question", () => {
  it('is written in our namespace, and a question with only media gets it in the game', () => {
    const document = parseXml(
      PACK.replace(
        '<question price="100" />',
        '<question price="100"><params><param name="question" type="content"><item type="image" isRef="True">a.png</item></param></params></question>',
      ),
    );

    const asked = withThemeQuestion(document, [0, 0], 'Хто це?');
    const xml = serializeXml(asked);

    expect(xml).toContain('xmlns:svoyak=');
    expect(themeQuestionOf(themeOf(asked, 0))).toBe('Хто це?');
    expect(parsePackage(xml).rounds[0]?.themes[0]?.questions[0]?.prompt[0]?.value).toBe('Хто це?');
  });

  it('is gone once cleared, and nothing changes when it is the same', () => {
    const asked = withThemeQuestion(parseXml(PACK), [0, 0], 'Хто це?');

    const cleared = withThemeQuestion(asked, [0, 0], '  ');

    expect(themeQuestionOf(themeOf(cleared, 0))).toBe('');
    expect(withThemeQuestion(asked, [0, 0], 'Хто це?')).toBe(asked);
  });
});
