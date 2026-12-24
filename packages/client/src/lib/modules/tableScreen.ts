import { NO_MODULE_CONTROLS } from '@svoyak/protocol';
import type { TableScreen } from '@/lib/modules/tableTypes';

/** The screen once the module is over: nothing to use, nothing open, nothing playing. */
export const ENDED_SCREEN = {
  controls: NO_MODULE_CONTROLS,
  race: null,
  media: null,
  cue: null,
} as const;

/** What the game draws around the module's stage, for React to subscribe to: the same object
 *  until it changes. */
export class ScreenStore {
  private screen: TableScreen = { ...ENDED_SCREEN, passedAll: [], answers: {}, proposal: null };
  private readonly listeners = new Set<() => void>();

  /** Hears every change; returns how to stop. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly current = (): TableScreen => this.screen;

  change(change: Partial<TableScreen>): void {
    this.screen = { ...this.screen, ...change };
    for (const listener of this.listeners) listener();
  }
}
