import { describe, expect, it } from 'vitest';
import { HOST_TOOLS, TOOL_ICONS } from '@/screens/game/tools/hostTools.ts';

describe('HOST_TOOLS', () => {
  it('offers every tool exactly once', () => {
    const listed = HOST_TOOLS.flatMap((section) => section.tools);

    expect([...listed].sort()).toEqual(Object.keys(TOOL_ICONS).sort());
  });

  it('keeps deleting the game apart, at the very bottom', () => {
    expect(HOST_TOOLS.at(-1)).toEqual({ id: 'danger', tools: ['delete'] });
  });
});
