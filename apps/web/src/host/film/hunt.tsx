/** Hide-and-seek for /cine.html: a round nobody plays, told by views as the room would send them. */
import { useEffect, useRef } from "react";
import { DEFAULT_PICKER_SETTINGS, type PickerHostView } from "@harre/core";
import p from "../picker/picker.module.css";
import type { Pupil } from "./cast";

export function Hunt({ all, teacher }: { all: readonly Pupil[]; /** the teacher picks a pair of eyes; otherwise the computer finds somebody */ teacher: boolean }) {
  const el = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false, drop = () => {};
    const timers: ReturnType<typeof setTimeout>[] = [];
    const base = { role: "host", mode: "picker", phase: "hiding", code: "000000", locked: false, settings: { ...DEFAULT_PICKER_SETTINGS, seeker: teacher ? "manual" : "bot" }, round: 1, players: all.map((x) => ({ id: x.id, name: x.name, avatar: x.code, connected: true })), spots: 8, hidden: all.length, sitOut: 0, connected: all.length, seed: 7, seekAt: 0, endsAt: 0, path: null, caught: null, manual: null, hides: null, bag: [] } as unknown as PickerHostView;
    const who = all[Math.min(1, all.length - 1)]!, slot = Math.min(2, all.length - 1), got = [{ id: who.id, name: who.name, spot: 2 }];
    void import("../picker/world").then(({ PickerWorld }) => dead ? null : PickerWorld.create(el.current!, tags.current!, base, { now: () => Date.now(), still: false, frozen: false, onLost: () => {}, onHero: () => {}, css: { name: p.tag!, spot: p.num!, bubble: p.bubble! }, text: { counting: "" }, panel: () => 0 })).then((w) => {
      if (!w) return;
      if (dead) return w.dispose();
      drop = () => w.dispose();
      el.current!.dataset.on = "";
      if (new URLSearchParams(location.search).has("gl")) (window as unknown as Record<string, unknown>).live = { kind: "hunt", stage: w.stage, scene: w };
      const at = (ms: number, x: () => object) => timers.push(setTimeout(() => { now = { ...now, ...x() }; w.sync(now); }, ms));
      let now = base;
      w.sync(now);
      if (teacher) {
        const manual = { count: all.length, gone: [] as number[], cur: null as number | null, from: null as number | null };
        at(1500, () => ({ phase: "seeking", manual }));
        at(7000, () => ({ manual: { ...manual, cur: slot }, seekAt: Date.now() }));
        at(12500, () => ({ phase: "caught", manual: { ...manual, gone: [slot], from: slot }, caught: got }));
      } else {
        at(1500, () => ({ phase: "seeking", seekAt: Date.now() + 500, path: [{ kind: "search", spot: 4, at: 1700, hold: 900 }, { kind: "catch", spot: 2, at: 4600, hold: 1200 }] }));
        at(8000, () => ({ phase: "caught", caught: got }));
      }
    });
    return () => { dead = true; timers.forEach(clearTimeout); drop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div style={{ position: "absolute", inset: 0 }} data-testid="hunt"><div ref={el} className={p.canvas} data-live="hunt" /><div ref={tags} className={p.tags} aria-hidden /></div>;
}
