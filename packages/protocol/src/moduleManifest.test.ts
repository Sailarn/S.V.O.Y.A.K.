import { describe, expect, it } from 'vitest';
import { checkManifest, MODULE_API, resultProblem } from './moduleManifest.ts';

const SPEED_ROUND = {
  id: 'speed-round',
  version: '1.0.0',
  api: MODULE_API,
  name: { uk: 'Самий Умний', ru: 'Самый Умный', en: 'The Smartest' },
  icon: 'icon',
  players: { min: 1, max: 1 },
  content: { type: 'object', properties: { questions: { type: 'array' } } },
  settings: { type: 'object', properties: { seconds: { type: 'number', default: 60 } } },
  limits: { maxScore: 60 },
  assets: [{ name: 'icon', file: 'assets/icon.png', type: 'image' }],
};

const check = (manifest: unknown) => checkManifest(JSON.stringify(manifest));

describe('checkManifest', () => {
  it('takes a manifest as the spec writes it', () => {
    expect(check(SPEED_ROUND)).toMatchObject({ ok: true, manifest: { id: 'speed-round' } });
  });

  it('says, field by field, what each wrong one must be', () => {
    const result = check({ ...SPEED_ROUND, id: 'Speed Round', version: '1' });

    expect(result).toEqual({
      ok: false,
      problems: [
        'module.json: "id" must be lowercase letters, digits and single dashes, starting with a letter, like "speed-round".',
        'module.json: "version" must be three whole numbers with dots, like "1.0.0".',
      ],
    });
  });

  it('refuses a module written for another API, saying which this game speaks', () => {
    const result = check({ ...SPEED_ROUND, api: 2 });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems[0]).toContain(`this game speaks module API ${MODULE_API}`);
  });

  it('catches an icon missing from the assets, and two assets of one name', () => {
    const asset = { name: 'intro', file: 'assets/a.mp4', type: 'video' };
    const result = check({ ...SPEED_ROUND, icon: 'logo', assets: [asset, asset] });

    expect(!result.ok && result.problems).toEqual([
      'module.json: two assets are named "intro". Give each asset its own name.',
      'module.json: "icon" is "logo", which is not in "assets". Add it there, or remove "icon".',
    ]);
  });

  it('says plainly when the file is not JSON at all', () => {
    expect(checkManifest('{ id: speed-round }')).toMatchObject({ ok: false });
  });
});

describe('resultProblem', () => {
  const table = { seats: [1, 2], price: 100, maxScore: 10 };

  it('takes points for seated seats, within the limit', () => {
    expect(
      resultProblem(
        {
          scores: [
            { seat: 1, delta: 700 },
            { seat: 2, delta: -1_000 },
          ],
        },
        table,
      ),
    ).toBeNull();
  });

  it('turns away an empty seat, a seat twice, and points beyond the limit', () => {
    expect(resultProblem({ scores: [{ seat: 3, delta: 100 }] }, table)).toContain('seat 3');
    expect(
      resultProblem(
        {
          scores: [
            { seat: 1, delta: 1 },
            { seat: 1, delta: 1 },
          ],
        },
        table,
      ),
    ).toContain('twice');
    expect(resultProblem({ scores: [{ seat: 1, delta: 1_000_000 }] }, table)).toContain(
      'limit of 1000',
    );
  });
});
