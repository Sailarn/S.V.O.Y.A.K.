import { describe, expect, it } from 'vitest';
import { decodeXml, encodeAttribute, encodeText } from './text.ts';

describe('decodeXml', () => {
  it('turns the five named entities and numeric ones into characters', () => {
    const decoded = decodeXml('&amp; &lt; &gt; &quot; &apos; &#1031; &#x0457;');

    expect(decoded).toBe(`& < > " ' Ї ї`);
  });

  it('leaves an unknown entity as written', () => {
    expect(decodeXml('&nbsp;')).toBe('&nbsp;');
  });
});

describe('encodeAttribute', () => {
  it('escapes what can break a double-quoted attribute', () => {
    expect(encodeAttribute(`Tom & "Jerry" <3`)).toBe('Tom &amp; &quot;Jerry&quot; &lt;3');
  });

  it('round-trips through decodeXml', () => {
    const value = `a & b < c "d" 'e'`;

    expect(decodeXml(encodeAttribute(value))).toBe(value);
  });
});

describe('encodeText', () => {
  it('escapes what can break element text', () => {
    expect(encodeText('1 < 2 & 3 > 0')).toBe('1 &lt; 2 &amp; 3 &gt; 0');
  });
});
