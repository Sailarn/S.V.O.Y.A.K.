import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { upgradeLegacyXml } from '../legacy/upgradeXml.ts';
import { SAMPLE_PACK_XML } from '../testing/fixture.ts';
import { newPack } from './factories.ts';
import { parseXml, serializeXml } from './xmlTree.ts';

const SCHEMA = join(import.meta.dirname, 'fixtures', 'siq_5.xsd');

function hasXmllint(): boolean {
  try {
    execFileSync('xmllint', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** `xmllint`'s verdict on a `content.xml` against SIGame's schema: '' when valid. */
function schemaErrors(xml: string): string {
  const file = join(mkdtempSync(join(tmpdir(), 'siq-schema-')), 'content.xml');
  writeFileSync(file, xml);
  try {
    execFileSync('xmllint', ['--noout', '--schema', SCHEMA, file], { stdio: 'pipe' });
    return '';
  } catch (error) {
    return String((error as { stderr?: Buffer }).stderr ?? error);
  }
}

describe.skipIf(!hasXmllint())('a saved pack against SIGame’s schema (needs xmllint)', () => {
  it('starts from a valid pack', () => {
    expect(schemaErrors(SAMPLE_PACK_XML)).toBe('');
  });

  it('stays valid once read and written', () => {
    const saved = serializeXml(parseXml(SAMPLE_PACK_XML));

    expect(schemaErrors(saved)).toBe('');
  });

  it('is valid when made new, in SIGame’s standard shape', () => {
    const pack = newPack({
      pack: 'New',
      round: (number) => `Round ${number}`,
      final: 'Final',
      author: 'Author',
      language: 'en-US',
      date: '09.10.2026',
      id: '00000000-0000-0000-0000-000000000001',
    });

    expect(schemaErrors(serializeXml(pack))).toBe('');
  });

  it('is valid once converted from the old format', () => {
    const old =
      '<?xml version="1.0" encoding="utf-8"?><package name="Old" version="4" id="1" xmlns="http://vladimirkhil.com/ygpackage3.0.xsd">' +
      '<info><authors><author>A</author></authors></info><rounds><round name="1"><themes><theme name="T"><questions>' +
      '<question price="100"><scenario><atom>Q</atom><atom type="marker" /><atom>Answer text</atom></scenario>' +
      '<right><answer>A</answer></right><wrong><answer>B</answer></wrong></question>' +
      '<question price="200"><type name="auction" /><scenario><atom>Q2</atom></scenario><right><answer>C</answer></right></question>' +
      '</questions></theme></themes></round></rounds></package>';

    expect(schemaErrors(upgradeLegacyXml(old))).toBe('');
  });
});
