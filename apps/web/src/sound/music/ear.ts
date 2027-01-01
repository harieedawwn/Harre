/**
 * The context time that comes out of the loudspeaker right now. `currentTime` alone moves in steps of the output buffer and runs ahead
 * of the ear; and the audio clock slips against the wall clock whenever a busy machine drops a buffer, so this is read afresh each time.
 */
export function audible(ctx: AudioContext): number {
  const rough = ctx.currentTime - (ctx.outputLatency || 0), o = ctx.getOutputTimestamp?.();
  if (!o?.contextTime || !o.performanceTime) return rough;
  const fine = o.contextTime + (performance.now() - o.performanceTime) / 1000;
  return Math.abs(fine - rough) < 0.3 ? fine : rough;
}
