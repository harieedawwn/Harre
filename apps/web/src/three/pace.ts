/** Big jobs in small pieces: whoever builds a scene asks here between two pieces, and the page draws, answers and moves on in between. */
export class Pace {
  private since = performance.now();
  /** ms of work before the page gets its turn */
  constructor(private budget = 24) {}
  async breathe(now = false): Promise<void> {
    if (!now && performance.now() - this.since < this.budget) return;
    await new Promise<void>((r) => setTimeout(r, 0));
    this.since = performance.now();
  }
}
