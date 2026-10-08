import { XMLParser } from 'fast-xml-parser';
import { describe, expect, it } from 'vitest';
import type { Pack } from '../model.ts';
import { parsePackage } from '../parse.ts';
import { upgradeLegacyXml } from './upgradeXml.ts';

const OLD_PACK = `<?xml version="1.0" encoding="utf-8"?>
<package name="Old &amp; gold" version="4" xmlns="http://vladimirkhil.com/ygpackage3.0.xsd">
  <info><authors><author>Old author</author></authors></info>
  <rounds><round name="1"><themes><theme name="T"><questions>
    <question price="100">
      <scenario><atom>What is it?</atom><atom type="marker" /><atom type="image">@answer.png</atom></scenario>
      <right><answer>It</answer></right>
      <wrong><answer>Not it</answer></wrong>
      <info><comments>Q comment</comments></info>
    </question>
    <question price="200">
      <type name="cat"><param name="theme">Cats</param><param name="cost">300</param></type>
      <scenario><atom>Cat question</atom></scenario>
      <right><answer>Cat</answer></right>
    </question>
  </questions></theme></themes></round></rounds>
</package>`;

/** What a pack plays as: everything the game reads, but the format version it was in. */
function playedAs(xml: string): Omit<Pack, 'formatVersion'> {
  const { formatVersion: _version, ...played } = parsePackage(xml);
  return played;
}

/** A question's child elements by name, in written order. */
function questionChildren(xml: string): string[][] {
  const tree = new XMLParser({ preserveOrder: true }).parse(xml) as Record<string, unknown>[];
  const names: string[][] = [];
  const walk = (nodes: unknown): void => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes as Record<string, unknown>[]) {
      const [name] = Object.keys(node).filter((key) => key !== ':@');
      if (name === undefined) continue;
      if (name === 'question') {
        names.push(
          (node[name] as Record<string, unknown>[]).flatMap((child) => Object.keys(child)),
        );
      }
      walk(node[name]);
    }
  };
  walk(tree);
  return names;
}

describe('upgradeLegacyXml', () => {
  it('plays exactly as the game reads the old pack', () => {
    const upgraded = upgradeLegacyXml(OLD_PACK);

    expect(playedAs(upgraded)).toEqual(playedAs(OLD_PACK));
  });

  it('is written as format 5, in SIGame’s current namespace', () => {
    const upgraded = upgradeLegacyXml(OLD_PACK);

    expect(upgraded).toContain('version="5"');
    expect(upgraded).toContain(
      'xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd"',
    );
    expect(upgraded).not.toContain('<scenario');
  });

  it('writes each question’s parts in the schema’s order', () => {
    const upgraded = upgradeLegacyXml(OLD_PACK);

    expect(questionChildren(upgraded)).toEqual([
      ['info', 'params', 'right', 'wrong'],
      ['params', 'right'],
    ]);
  });
});
