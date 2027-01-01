import { useEffect, useRef } from "react";
import type { AnyHostView } from "@harre/core";
import { sfx, type CueId, type Group, type Stop } from "./engine";
import { isOwned, takeover } from "../host/live/own";
import { carried, gongRang, onCarried } from "./music/carried";
import { boardCues, hostCues, type Cue } from "./viewCues";

const GROUPS: Record<string, Group[]> = { classic: ["quiz", "end"], team: ["quiz", "end"], picker: ["quiz", "picker"], poll: ["quiz", "tools"], wall: ["quiz", "tools"], split: ["quiz", "tools"], tug: ["quiz", "end", "modes"], race: ["quiz", "end", "modes"], cup: ["quiz", "duel"], tea: ["quiz", "duel", "modes"] };
const motion = () => ({ high: 1, medium: 0.85 })[document.documentElement.dataset.motion as "high"] ?? (document.documentElement.dataset.motion ? 0 : 1);
const LAST = 5; // seconds

let pending: { id: CueId; stop: Stop; later: boolean }[] = [];
function run(cues: Cue[]) {
  for (const { id, ...o } of cues) if (!isOwned(id)) pending.push({ id, stop: sfx.play(id, o), later: !!o.delay }); // else the 3D scene on this screen plays it when it happens
}
/** the board comes later than its view when a rare moment had the screen first */
export const playBoardCues = (v: Parameters<typeof boardCues>[0]) => run(boardCues(v));

/** Projector: plays the right cues when the room's view changes. One line in host/App.tsx. */
export function useViewSounds(view: AnyHostView | null, now: () => number): void {
  const prev = useRef<AnyHostView | null>(null);
  const clock = useRef(now);
  clock.current = now;

  // primary buttons get a soft press; every other click stays silent
  useEffect(() => {
    void sfx.load("quiz");
    const f = (e: Event) => {
      const b = (e.target as Element | null)?.closest?.("button:enabled, a");
      if (b && (b.hasAttribute("data-primary") || /(^|\s)_btn_/.test(b.className))) sfx.play("ui.press");
    };
    document.addEventListener("click", f, true);
    return () => document.removeEventListener("click", f, true);
  }, []);

  const mode = !view ? null : "mode" in view ? (view.mode as string) : "classic";
  useEffect(() => { if (mode) for (const g of GROUPS[mode] ?? []) void sfx.load(g); }, [mode]);

  useEffect(() => {
    const p = prev.current;
    prev.current = view;
    if (!view) return;
    if (p && p.phase !== view.phase && view.phase !== "open") { pending.forEach((x) => x.later && x.stop()); pending = []; } // the show moved on
    run(hostCues(p, view, motion()).filter((c) => c.id !== "q.timeup" || !gongRang())); // the gong of the music has said it
  }, [view]);
  useEffect(() => {
    const f = () => { pending = pending.filter((x) => !isOwned(x.id) || (x.stop(), false)); };
    takeover.add(f);
    return () => void takeover.delete(f);
  }, []);

  // the last five seconds: one sound that ends exactly at the bell, cut short when the question closes early. Music counts down by itself
  const q = view && "closesAt" in view && "question" in view && view.phase === "open" && view.pausedAt === null && view.question && view.question.type !== "info" && view.question.type !== "song" && view.question.timeMs > (LAST + 2) * 1000 ? view : null;
  const closesAt = q?.closesAt ?? 0;
  useEffect(() => {
    if (!closesAt) return;
    let stop: Stop | null = null;
    let id = 0;
    const tick = () => {
      if (carried()) return;
      const late = Math.max(0, LAST - (closesAt - clock.current()) / 1000);
      if (late < LAST - 0.5) stop = sfx.play("q.last", { offset: late });
    };
    const arm = () => { clearTimeout(id); id = window.setTimeout(tick, Math.max(0, closesAt - clock.current() - LAST * 1000)); };
    arm();
    // music came in (after a reload) or went (switched off) while the clock runs
    const off = onCarried(() => { if (carried()) { stop?.(0.3); stop = null; } else if (!stop && closesAt > clock.current()) arm(); });
    return () => { off(); clearTimeout(id); stop?.(0.08); };
  }, [closesAt]);
}
