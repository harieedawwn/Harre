/**
 * What pupils do in the hall, on its way from the socket to the screen. It bypasses React: a tap moves one figure, not the page.
 * It also remembers where everybody is, so that another mode's lobby, or a reloaded page, finds them where they were.
 */
import type { Emote, HallPlace } from "@harre/core";

export type HallMsg = { t: "go"; id: string; x: number; z: number } | { t: "emote"; id: string; emote: Emote } | /** tea: round to the class, or back to the counter */ { t: "turn"; id: string };
export interface Stand { x: number; z: number; h: number }

/** the picture as the teacher zooms and moves it (page pixels); set by whichever version of the hall runs */
export interface HallView {
  /** k > 1 = closer, keeping what is under the point where it is; `direct` = follow the fingers without delay */
  zoom(x: number, y: number, k: number, direct?: boolean): void;
  pan(dx: number, dy: number): void;
  reset(): void;
}

const ears = new Set<(m: HallMsg) => void>();
export const hallBus = {
  /** last tap and dance per person, as the server keeps them */
  asked: new Map<string, HallPlace>(),
  /** where the last scene left them */
  stood: new Map<string, Stand>(),
  /** who is under this point of the page (set by the scene that runs) */
  pick: null as ((x: number, y: number) => string | null) | null,
  view: null as HallView | null,
  on(f: (m: HallMsg) => void) {
    ears.add(f);
    return () => void ears.delete(f);
  },
  push(m: HallMsg) {
    if (m.t === "emote" && (m.emote as string) === "turn") m = { t: "turn", id: m.id };
    if (m.t === "turn") return ears.forEach((f) => f(m));
    if (m.t === "go") this.asked.set(m.id, { x: m.x, z: m.z });
    else this.asked.set(m.id, { ...this.asked.get(m.id), emote: isDance(m.emote) ? m.emote : undefined });
    ears.forEach((f) => f(m));
  },
  /** a page that was just opened hears where everybody is */
  places(at: Record<string, HallPlace>) {
    for (const [id, p] of Object.entries(at)) {
      const old = this.asked.get(id);
      this.asked.set(id, p);
      if (p.x !== undefined && p.z !== undefined && (old?.x !== p.x || old?.z !== p.z)) ears.forEach((f) => f({ t: "go", id, x: p.x!, z: p.z! }));
      if (p.emote && old?.emote !== p.emote) ears.forEach((f) => f({ t: "emote", id, emote: p.emote! }));
    }
  },
  /** another room */
  clear() {
    this.asked.clear();
    this.stood.clear();
  },
};
const ONCE: ReadonlySet<Emote> = new Set(["wave", "clap", "jump", "laugh"]);
export const isDance = (e: Emote) => !ONCE.has(e);
