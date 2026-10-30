import { describe, expect, it } from 'vitest';
import { NO_MODULE_CONTROLS } from './moduleCell.ts';
import { controlAllowed, controlMessage, type ModuleControls } from './moduleControls.ts';

const HOST = { role: 'host', seat: null } as const;
const withHost = (host: ModuleControls['host']): ModuleControls => ({
  ...NO_MODULE_CONTROLS,
  host,
});

describe('controlAllowed', () => {
  it('lets the host give a verdict only while the verdict is on', () => {
    expect(controlAllowed(withHost(['verdict']), HOST, 'right')).toBe(true);
    expect(controlAllowed(withHost(['multiplier']), HOST, 'right')).toBe(false);
  });
});

describe('controlMessage', () => {
  it("carries the host's multiplier on a verdict when the module offers it", () => {
    const controls = withHost(['verdict', 'multiplier']);

    const message = controlMessage(controls, HOST, { control: 'right', multiplier: 0.5 });

    expect(message).toEqual({ t: 'control', from: HOST, control: 'right', multiplier: 0.5 });
  });

  it('drops a multiplier the module does not offer', () => {
    const message = controlMessage(withHost(['verdict']), HOST, {
      control: 'wrong',
      multiplier: 2,
    });

    expect(message).toEqual({ t: 'control', from: HOST, control: 'wrong' });
  });

  it('drops a multiplier on anything but a verdict', () => {
    const controls = withHost(['verdict', 'multiplier', 'next']);

    const message = controlMessage(controls, HOST, { control: 'next', multiplier: 2 });

    expect(message).toEqual({ t: 'control', from: HOST, control: 'next' });
  });

  it("keeps a player's value", () => {
    const player = { role: 'player', seat: 2 } as const;

    const message = controlMessage(NO_MODULE_CONTROLS, player, { control: 'answer', value: 'A' });

    expect(message).toEqual({ t: 'control', from: player, control: 'answer', value: 'A' });
  });
});
