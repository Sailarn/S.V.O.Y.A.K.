import { describe, expect, it } from 'vitest';
import { parsePackage } from '../parse.ts';
import { moduleCellOf, modulesUsed, withModuleCell } from './module.ts';
import { itemAt } from './structure.ts';
import { parseXml, serializeXml } from './xmlTree.ts';

const PACK = `<?xml version="1.0" encoding="utf-8"?>
<package name="P" version="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd"><rounds><round name="1"><themes><theme name="T"><questions><question price="100"><params><param name="question" type="content"><item>q</item></param></params><right><answer>a</answer></right></question></questions></theme></themes></round></rounds></package>`;

const CELL = {
  ref: 'speed-round@0.1.0',
  content: { questions: [{ text: 'Столиця Франції?', answer: 'Париж & Ко' }] },
  settings: { seconds: 60 },
};

describe('a module cell in the pack', () => {
  it('is written so the game reads it back exactly, our namespace declared once', () => {
    const changed = withModuleCell(parseXml(PACK), [0, 0, 0], CELL);
    const xml = serializeXml(changed);

    expect(xml.match(/xmlns:svoyak=/g)).toHaveLength(1);
    expect(parsePackage(xml).rounds[0]?.themes[0]?.questions[0]?.module).toEqual(CELL);
    expect(modulesUsed(changed)).toEqual(['speed-round@0.1.0']);
  });

  it('reads back what it wrote, and goes away entirely when cleared', () => {
    const set = withModuleCell(parseXml(PACK), [0, 0, 0], CELL);
    const question = itemAt(set, [0, 0, 0]);
    const cleared = withModuleCell(set, [0, 0, 0], null);

    expect(question && moduleCellOf(question)).toEqual(CELL);
    expect(serializeXml(cleared)).not.toContain('svoyak:module');
    expect(serializeXml(cleared)).not.toContain('svoyak:content');
    expect(modulesUsed(cleared)).toEqual([]);
  });
});
