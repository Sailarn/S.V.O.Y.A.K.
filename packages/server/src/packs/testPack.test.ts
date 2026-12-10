import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseRightPoint } from '@svoyak/protocol';
import { contentSteps, everyQuestion, parsePackage } from '@svoyak/siq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type ImportedPack, importPack } from './import.ts';

// The test pack (fixtures/test-pack): every question type and variant the game plays, one
// question each — built with its own script and imported the way a host's upload is, so
// the pack, the reader and the importer cannot drift apart unnoticed.
const fixture = fileURLToPath(new URL('../../../../fixtures/test-pack/', import.meta.url));
const workspace = mkdtempSync(join(tmpdir(), 'svoyak-test-pack-'));
const pack = parsePackage(readFileSync(join(fixture, 'content.xml'), 'utf8'));
const questions = [...everyQuestion(pack)];
let imported: ImportedPack;

beforeAll(async () => {
  process.env.SVOYAK_DATA_DIR = workspace;
  const built = execFileSync(join(fixture, 'build.sh'), { encoding: 'utf8' }).trim();
  imported = await importPack('svoyak-test.siq', Readable.from(readFileSync(built)));
});

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe('the test pack', () => {
  it('imports with every file it names, and nothing it does not', () => {
    expect(imported.report.missing).toEqual([]);
    expect(imported.report.unused).toEqual([]);
    expect(imported.report.external).toEqual([]);
  });

  it('has a round of three themes, one of three and a final of three', () => {
    expect(pack.rounds.map((round) => [round.kind, round.themes.length])).toEqual([
      ['normal', 3],
      ['normal', 3],
      ['final', 3],
    ]);
  });

  it('carries its logo, authors and every kind of note', () => {
    expect(pack.logo).toMatchObject({ value: 'logo.png', source: 'pack' });
    expect(pack.authors).toHaveLength(2);
    expect(pack.rounds.every((round) => round.comment)).toBe(true);
    expect(questions.some((question) => question.hostNote)).toBe(true);
    expect(questions.some((question) => question.comment)).toBe(true);
  });

  it('has a question of every type', () => {
    expect(new Set(questions.map((question) => question.kind))).toEqual(
      new Set([
        'simple',
        'secret',
        'secretPublicPrice',
        'secretNoQuestion',
        'stake',
        'stakeAll',
        'noRisk',
        'forAll',
      ]),
    );
  });

  it('has lettered options, three steps, a timed step and its own answer time', () => {
    expect(questions.filter((question) => question.options)).toHaveLength(2);
    expect(questions.some((question) => contentSteps(question.prompt).length === 3)).toBe(true);
    expect(questions.some((question) => question.prompt.some((item) => item.seconds === 2))).toBe(
      true,
    );
    expect(questions.some((question) => question.answerSeconds === 45)).toBe(true);
  });

  it('has a picture-point question with a picture and a spot to find', () => {
    const pointed = questions.find((question) => question.point);

    expect(pointed?.point).toEqual({ deviation: 0.05 });
    expect(parseRightPoint(pointed?.right[0])).toEqual({ x: 0.75, y: 0.7, ratio: 1.6 });
    expect(pointed?.prompt.some((item) => item.kind === 'image')).toBe(true);
  });

  it("has a host's line, background music, several right answers and a cat its picker may keep", () => {
    const items = questions.flatMap((question) => question.prompt);

    expect(items.some((item) => item.placement === 'replic')).toBe(true);
    expect(
      items.some(
        (item) => item.kind === 'audio' && item.placement === 'background' && !item.waitForFinish,
      ),
    ).toBe(true);
    expect(questions.some((question) => question.right.length > 1)).toBe(true);
    expect(questions.some((question) => question.secret?.selectionMode === 'any')).toBe(true);
  });

  it('has a number question with its margin', () => {
    const numbered = questions.find((question) => question.number);

    expect(numbered?.number).toEqual({ deviation: 2 });
    expect(numbered?.right).toEqual(['1914']);
  });
});
