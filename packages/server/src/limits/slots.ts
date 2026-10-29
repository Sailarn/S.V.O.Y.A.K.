/** How many of something run at once — per key (an address) and in all. A slot taken is given
 *  back by the function `take` hands over, once the work is done. */
export class Slots {
  private readonly held = new Map<string, number>();
  private total = 0;

  constructor(private readonly most: { perKey: number; inAll: number }) {}

  /** A slot for `key`, as the function that gives it back; null when none is free. */
  take(key: string): (() => void) | null {
    const mine = this.held.get(key) ?? 0;
    if (mine >= this.most.perKey || this.total >= this.most.inAll) return null;

    this.held.set(key, mine + 1);
    this.total += 1;
    let given = false;
    return () => {
      if (given) return;
      given = true;
      this.total -= 1;
      const left = (this.held.get(key) ?? 1) - 1;
      if (left === 0) this.held.delete(key);
      else this.held.set(key, left);
    };
  }
}
