import { describe, expect, it } from 'vitest';
import { emptyOf } from '@/screens/editor/formSchema';

describe('emptyOf', () => {
  it('fills a new value from the schema: defaults where given, an empty one of each type where not', () => {
    const value = emptyOf({
      type: 'object',
      properties: {
        seconds: { type: 'integer', default: 60 },
        who: { type: 'string', enum: ['picker', 'picker-hands'] },
        questions: { type: 'array', items: { type: 'object' } },
        title: { type: 'string' },
        open: { type: 'boolean' },
      },
    });

    expect(value).toEqual({ seconds: 60, who: 'picker', questions: [], title: '', open: false });
  });
});
