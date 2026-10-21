import { describe, expect, it } from 'vitest';
import { csvFields } from './csvLine.ts';

describe('csvFields', () => {
  it('splits on commas, but not inside quotes', () => {
    expect(csvFields('1.0.0.0,1.0.0.255,OC,AU,Queensland,"South Brisbane, QLD",-27.4,153')).toEqual(
      ['1.0.0.0', '1.0.0.255', 'OC', 'AU', 'Queensland', 'South Brisbane, QLD', '-27.4', '153'],
    );
  });

  it('reads a doubled quote as a quote', () => {
    expect(csvFields('"say ""hi""",x')).toEqual(['say "hi"', 'x']);
  });
});
