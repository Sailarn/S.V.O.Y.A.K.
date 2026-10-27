import { limitOf } from './settings.ts';

/** Live connections, counted by address and in total (D-163). */
export class ConnectionCount {
  private readonly byAddress = new Map<string, number>();
  private total = 0;

  /** Counts a new connection in, if there is room for it; whether there was. */
  admit(address: string): boolean {
    const fromAddress = this.byAddress.get(address) ?? 0;
    if (this.total >= limitOf('SVOYAK_MAX_CONNECTIONS')) return false;
    if (fromAddress >= limitOf('SVOYAK_CONNECTIONS_PER_ADDRESS')) return false;

    this.byAddress.set(address, fromAddress + 1);
    this.total += 1;
    return true;
  }

  /** How many are open right now. */
  get size(): number {
    return this.total;
  }

  /** An admitted connection closed. */
  release(address: string): void {
    const fromAddress = this.byAddress.get(address) ?? 0;
    if (fromAddress <= 1) this.byAddress.delete(address);
    else this.byAddress.set(address, fromAddress - 1);
    this.total = Math.max(0, this.total - 1);
  }
}
