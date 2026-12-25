/**
 * A 3D scene on a quiz screen. The scenes (scenes.ts, three.js) are one lazy chunk; this wrapper decides whether they may
 * run at all, shows the flat version until the first frame is ready or when there is no usable graphics card, and cleans up.
 * One scene is mounted at a time, so there is one WebGL context at a time.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { learnSlow, level, weak } from "../motion";
import { quiet } from "../shell/vt";
import { sfx } from "../../sound";
import { own } from "./own";
import type { SceneKind, SceneState, Runner } from "./scenes";
import s from "./live.module.css";

/** A browser that draws WebGL on the processor is slower than the flat screens: it gets those. `?gl` forces 3D (tests). */
let gl: boolean | undefined;
const forced = new URLSearchParams(location.search).has("gl");
export function hasGl(): boolean {
  if (gl !== undefined) return gl;
  try {
    const g = document.createElement("canvas").getContext("webgl2", forced ? {} : { failIfMajorPerformanceCaveat: true });
    const info = g?.getExtension("WEBGL_debug_renderer_info");
    const slow = !forced && info && /swiftshader|llvmpipe|softpipe|basic render/i.test(String(g!.getParameter(info.UNMASKED_RENDERER_WEBGL))); // not every browser owns up to it
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return (gl = !!g && !slow);
  } catch {
    return (gl = false);
  }
}
/** Told when the scene on the screen can be seen (or the flat version stands in for it), and with false when it goes: what is timed starts from there. */
export const LiveSeen = createContext<(on: boolean) => void>(() => {});
/** [is this screen in 3D, `onReady` for <Live>]: places for the figures or the flat pictures */
export const use3D = (): [boolean, (ok: boolean) => void] => useState(can3D);
/** twelve lanes need a wide picture */
export const useWide3D = (): [boolean, (ok: boolean) => void] => useState(() => can3D() && innerWidth > innerHeight);
export const can3D = () => level() !== "off" && hasGl();
const chunk = () => import("./scenes");
/** the film after the last question: never at motion low or off, never on the flat screens */
export const canFilm = () => can3D() && level() !== "low";
/** while people join: code, bodies and clips, so the first board opens at once */
export const warm3D = (mode: string) => { if (can3D()) void chunk().then((m) => m.warm(mode === "tug" || mode === "race" || mode === "cup"), () => { /* offline: the flat version plays */ }); };

const OWN: Record<SceneKind, readonly string[]> = { hall: ["lobby.land"], podium: ["end.place", "end.winner"], tug: ["tug.", "end.winner"], race: ["race."], moment: ["moment.", "board.lead", "ui.press"], film: ["end."], cine: ["end."], duel: [] };

/**
 * `area` = selector of the element the scene is framed in; the canvas itself covers the whole stage, so people can fall in from
 * above. Wait-free: `flat` stays until 3D is there; pass null where an empty second is better than a swap.
 */
export function Live<K extends SceneKind>({ kind, state, area, flat, onReady }: { kind: K; state: SceneState[K]; area?: string; flat: ReactNode; onReady?: (ok: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const run = useRef<Runner<K> | null>(null);
  const last = useRef(state);
  last.current = state;
  const [on, setOn] = useState<"wait" | "3d" | "flat">(() => (can3D() ? "wait" : "flat"));
  const told = useRef(onReady);
  told.current = onReady;
  const seen = useContext(LiveSeen);
  useEffect(() => {
    if (on === "flat") { told.current?.(false); seen(true); return; }
    seen(false);
    let dead = false;
    const lv = level();
    const release = lv === "low" ? () => {} : own(OWN[kind]);
    const fail = () => { if (!dead) { release(); setOn("flat"); } };
    void chunk().then((m) => m.start(kind, box.current!, last.current, {
      area: () => (area ? document.querySelector<HTMLElement>(area) : null),
      still: lv === "low", k: lv === "medium" ? 0.85 : 1, calm: lv !== "high" || weak(), weak: weak(), onSlow: learnSlow, quiet, css: s,
      say: (id, o) => void sfx.play(id, o), onLost: fail, dead: () => dead,
    })).then((r) => {
      if (!r) return;
      if (dead) return r.dispose();
      run.current = r;
      r.set(last.current);
      setOn("3d");
      told.current?.(true);
      seen(true);
    }).catch(fail);
    return () => { dead = true; release(); if (run.current) seen(false); run.current?.dispose(); run.current = null; };
  }, [kind, on === "flat"]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run.current?.set(state); }, [state]);
  return (
    <>
      {on !== "flat" && <div ref={box} className={s.live} data-live={kind} data-on={on === "3d" || undefined} aria-hidden />}
      {on !== "3d" && <div className={s.flat} data-wait={on === "wait" || undefined}>{flat}</div>}
    </>
  );
}
