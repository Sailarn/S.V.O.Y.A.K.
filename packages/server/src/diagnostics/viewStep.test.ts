import { describe, expect, it } from 'vitest';
import { viewStep } from './viewStep.ts';

describe('viewStep', () => {
  it('says the copies match when the screen holds the view the server sent', () => {
    const step = viewStep({ rev: 4, print: 'abc' }, { rev: 4, print: 'abc' });

    expect(step).toEqual({ serverRev: 4, inStep: true });
  });

  it('flags a copy fallen out of step: the same view by count, another by content', () => {
    const step = viewStep({ rev: 4, print: 'abc' }, { rev: 4, print: 'def' });

    expect(step).toEqual({ serverRev: 4, inStep: false });
  });

  it('says nothing about the match while a patch is on its way', () => {
    const step = viewStep({ rev: 3, print: 'abc' }, { rev: 4, print: 'def' });

    expect(step).toEqual({ serverRev: 4, inStep: null });
  });

  it('adds nothing to a report that names no view', () => {
    const step = viewStep({ ms: 40 }, { rev: 4, print: 'def' });

    expect(step).toEqual({});
  });
});
