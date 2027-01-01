/** Hall constants and the phone's own limits. No imports: phone code may load this file (`@harre/core/modes/hall/pace.ts`). */
/** `go` counts in steps of the hall's floor, one byte each way */
export const HALL_STEPS = 255;
export const HALL_SPEAKERS = 4;
/** one tap, and one emote, per phone and this long */
export const GO_GAP_MS = 700;
export const EMOTE_GAP_MS = 1200;
/** Twenty messages are one billed request: after a burst of 8 a phone gets one message per 1.2 s, whatever it taps. */
export const HALL_BURST = 8;
export const HALL_REFILL_MS = 1200;
/** the first eight are dances and go on until the next tap */
export const EMOTES = ["twist", "chicken", "egypt", "cabbage", "salsa", "monkey", "hippo", "bear", "wave", "clap", "jump", "laugh"] as const;
export type Emote = (typeof EMOTES)[number];
/** at the counter of the tea shop: turn round, to the class or back. Travels like an emote, and the hall does not know it */
export const TURN = "turn";
export const DANCES: readonly Emote[] = EMOTES.slice(0, 8);

/** What a phone may send and when. Of the taps that came too early only the last one counts. */
export class Pace<T extends { t: string }> {
  private next: Record<string, number> = {};
  private full = 0;
  private waiting = new Map<string, T>();

  /** when this kind may go out next */
  at(kind: string, now: number): number {
    return Math.max(now, this.next[kind] ?? 0, this.full - (HALL_BURST - 1) * HALL_REFILL_MS);
  }
  /** a tap: kept until `due` hands it out */
  put(m: T) {
    this.waiting.set(m.t, m);
  }
  /** what may be sent now, and in how many ms to ask again (null = nothing waits) */
  due(now: number): { send: T[]; again: number | null } {
    const send: T[] = [];
    let again: number | null = null;
    for (const [kind, m] of [...this.waiting]) {
      const at = this.at(kind, now);
      if (at > now) {
        again = Math.min(again ?? Infinity, at - now);
        continue;
      }
      this.waiting.delete(kind);
      this.next[kind] = now + (kind === "go" ? GO_GAP_MS : EMOTE_GAP_MS);
      this.full = Math.max(this.full, now) + HALL_REFILL_MS;
      send.push(m);
    }
    return { send, again };
  }
  clear() {
    this.waiting.clear();
  }
}
