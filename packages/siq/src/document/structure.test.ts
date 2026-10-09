import { describe, expect, it } from 'vitest';
import { attributeValue, withAttribute } from './edit.ts';
import {
  cloneItem,
  insertItem,
  itemAt,
  itemCount,
  moveItem,
  relocateItem,
  removeItem,
  updateItem,
} from './structure.ts';
import { parseXml, serializeXml, type XmlElement } from './xmlTree.ts';

const PACK = `<package name="P" version="5">
  <rounds>
    <round name="R1">
      <themes>
        <theme name="T1">
          <questions>
            <question price="100" />
            <question price="200" />
          </questions>
        </theme>
      </themes>
    </round>
    <round name="R2" />
  </rounds>
</package>`;

function element(name: string, attributes: Record<string, string> = {}): XmlElement {
  return {
    kind: 'element',
    name,
    attributes: Object.entries(attributes).map(([key, value]) => ({ name: key, value })),
    children: [],
  };
}

function prices(xml: string): (string | undefined)[] {
  const document = parseXml(xml);
  return Array.from({ length: itemCount(document, [0, 0]) }, (_, index) => {
    const question = itemAt(document, [0, 0, index]);
    return question && attributeValue(question, 'price');
  });
}

describe('itemAt', () => {
  it('finds a round, theme or question by its path', () => {
    const document = parseXml(PACK);
    const question = itemAt(document, [0, 0, 1]);

    expect(question && attributeValue(question, 'price')).toBe('200');
    expect(itemAt(document, [1])?.name).toBe('round');
  });

  it('is undefined past the end', () => {
    expect(itemAt(parseXml(PACK), [5])).toBeUndefined();
  });
});

describe('updateItem', () => {
  it('changes one item in a new document, the old one untouched', () => {
    const document = parseXml(PACK);

    const changed = updateItem(document, [0, 0], (theme) => withAttribute(theme, 'name', 'New'));

    expect(serializeXml(changed)).toContain('<theme name="New">');
    expect(serializeXml(document)).toContain('<theme name="T1">');
  });

  it('gives back the same document when the path leads nowhere', () => {
    const document = parseXml(PACK);

    expect(updateItem(document, [7, 0], (theme) => withAttribute(theme, 'name', 'X'))).toBe(
      document,
    );
  });
});

describe('insertItem', () => {
  it('puts the item at its place, indented like its siblings', () => {
    const document = parseXml(PACK);

    const inserted = insertItem(document, [0, 0], 1, element('question', { price: '150' }));

    expect(serializeXml(inserted)).toContain(
      '<question price="100" />\n            <question price="150" />\n            <question price="200" />',
    );
  });

  it('adds at the end, indented like its siblings', () => {
    const document = parseXml(PACK);

    const inserted = insertItem(document, [0, 0], 2, element('question', { price: '300' }));

    expect(prices(serializeXml(inserted))).toEqual(['100', '200', '300']);
    expect(serializeXml(inserted)).toContain(
      '<question price="200" />\n            <question price="300" />\n          </questions>',
    );
  });

  it('makes the container when the parent has none yet', () => {
    const document = parseXml(PACK);

    const inserted = insertItem(document, [1], 0, element('theme', { name: 'Fresh' }));

    expect(itemAt(inserted, [1, 0])?.attributes).toEqual([{ name: 'name', value: 'Fresh' }]);
  });
});

describe('removeItem', () => {
  it('takes the item out, and its indentation with it', () => {
    const document = parseXml(PACK);

    const removed = removeItem(document, [0, 0, 0]);

    expect(serializeXml(removed)).toContain(
      '<questions>\n            <question price="200" />\n          </questions>',
    );
  });
});

describe('moveItem', () => {
  it('swaps an item with its neighbour', () => {
    const document = parseXml(PACK);

    const moved = moveItem(document, [0, 0, 1], -1);

    expect(prices(serializeXml(moved))).toEqual(['200', '100']);
  });

  it('leaves the document as it is when there is nowhere to go', () => {
    const document = parseXml(PACK);

    expect(moveItem(document, [0, 0, 1], 1)).toBe(document);
  });
});

describe('cloneItem', () => {
  it('puts a copy right after the original, and the two change apart', () => {
    const document = parseXml(PACK);

    const cloned = cloneItem(document, [0, 0, 0]);
    const changed = updateItem(cloned, [0, 0, 1], (question) =>
      withAttribute(question, 'price', '999'),
    );

    expect(prices(serializeXml(cloned))).toEqual(['100', '100', '200']);
    expect(prices(serializeXml(changed))).toEqual(['100', '999', '200']);
  });
});

describe('itemCount', () => {
  it('counts the items under a parent', () => {
    const document = parseXml(PACK);

    expect([itemCount(document, []), itemCount(document, [0]), itemCount(document, [1])]).toEqual([
      2, 1, 0,
    ]);
  });
});

const TWO_THEMES = `<package name="P" version="5"><rounds><round name="R1"><themes><theme name="T1"><questions><question price="100" /><question price="200" /><question price="300" /></questions></theme><theme name="T2"><questions><question price="900" /></questions></theme></themes></round><round name="R2" /></rounds></package>`;

function pricesIn(xml: string, theme: number): (string | undefined)[] {
  const document = parseXml(xml);
  return Array.from({ length: itemCount(document, [0, theme]) }, (_, index) => {
    const question = itemAt(document, [0, theme, index]);
    return question && attributeValue(question, 'price');
  });
}

describe('relocateItem', () => {
  it('moves a question into another theme, at the place given', () => {
    const moved = relocateItem(parseXml(TWO_THEMES), [0, 0, 1], [0, 1], 1);

    expect(pricesIn(serializeXml(moved), 0)).toEqual(['100', '300']);
    expect(pricesIn(serializeXml(moved), 1)).toEqual(['900', '200']);
  });

  it('moves within the same theme, counting the place before the item left', () => {
    const moved = relocateItem(parseXml(TWO_THEMES), [0, 0, 0], [0, 0], 3);

    expect(pricesIn(serializeXml(moved), 0)).toEqual(['200', '300', '100']);
  });

  it('moves a theme into another round', () => {
    const moved = relocateItem(parseXml(TWO_THEMES), [0, 1], [1], 0);

    expect(itemCount(moved, [0])).toBe(1);
    expect(itemAt(moved, [1, 0])?.attributes).toEqual([{ name: 'name', value: 'T2' }]);
  });

  it('gives back the same document for a move to where the item already is', () => {
    const document = parseXml(TWO_THEMES);

    expect(relocateItem(document, [0, 0, 1], [0, 0], 2)).toBe(document);
    expect(relocateItem(document, [0, 0, 1], [0, 0], 1)).toBe(document);
  });
});
