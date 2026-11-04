import { describe, expect, it } from 'vitest';
import { emptyOf, localizedSchema } from '@/screens/editor/formSchema';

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

describe('localizedSchema', () => {
  it('reads every title, description and option name given per language in the one asked for', () => {
    const schema = localizedSchema(
      {
        type: 'object',
        properties: {
          who: {
            type: 'string',
            title: { uk: 'Хто грає', ru: 'Кто играет', en: 'Who plays' },
            description: { uk: 'Опис', ru: 'Описание', en: 'What it means' },
            enum: ['picker', 'anyone'],
            enumNames: [{ uk: 'Вибирач', en: 'The picker' }, 'Anyone'],
          },
          questions: { type: 'array', items: { type: 'string', title: { uk: 'Питання' } } },
        },
      },
      'en',
    );

    expect(schema.properties?.who).toEqual({
      type: 'string',
      title: 'Who plays',
      description: 'What it means',
      enum: ['picker', 'anyone'],
      enumNames: ['The picker', 'Anyone'],
    });
    expect(schema.properties?.questions?.items?.title).toBe('Питання');
  });
});
