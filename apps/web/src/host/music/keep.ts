/**
 * Keeping a track with the clock of its match without ever bending it: its speed is 1, always (a pitch that goes up and down is heard at once). Small
 * differences stay as they are, and the picture of the closing follows the gong (`gong.lag`); only a large one is mended, by a leap. Pure: no browser.
 */
/** s: what may stay */
export const OFF = 0.3;
/** ms: two leaps are never closer */
export const REST = 10_000;
/** s out, and s in again, around a leap */
export const DIP = 0.08;

export class Keeper {
  private off = 0;
  private last = -Infinity;
  /** one look at it, several times a second; `heard` and `want` in s, `now` in ms of a clock that only goes on. true = leap to `want` */
  look(heard: number, want: number, now: number): boolean {
    if (Math.abs(heard - want) <= OFF) return (this.off = 0), false;
    // one look alone may be the clock of the room being set right
    if (++this.off < 2 || !this.may(now)) return false;
    return this.leapt(now), true;
  }
  may = (now: number) => now - this.last >= REST;
  leapt(now: number) { this.off = 0; this.last = now; }
}
/** s by which the music is behind the clock of the room (negative: ahead); 0 when nothing is heard */
export const gong = { lag: 0 };
export const lagOf = (heard: number, want: number) => Math.max(-OFF, Math.min(OFF, want - heard));
