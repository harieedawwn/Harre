/** A pause: what moves on the projector stands where it is and goes on from there. Scenes in 3D read `data-halt` (three/stage.ts). */
import { useEffect } from "react";
import { loadGsap } from "./motion";

export function useHalt(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const held = new Set<Animation>(), root = document.documentElement;
    let gsap: Awaited<ReturnType<typeof loadGsap>> | null = null, dead = false;
    const hold = () => {
      for (const a of document.getAnimations()) {
        const el = (a.effect as KeyframeEffect | null)?.target;
        // the bar and its row stay alive
        if (a.playState === "running" && el?.closest("[data-view]")) { a.pause(); held.add(a); }
      }
    };
    root.dataset.halt = "";
    hold();
    // a page opened in the middle of a pause starts its animations a little later
    const id = setTimeout(hold, 120);
    void loadGsap().then((g) => { if (!dead) (gsap = g).globalTimeline.pause(); });
    return () => {
      dead = true;
      clearTimeout(id);
      delete root.dataset.halt;
      gsap?.globalTimeline.resume();
      held.forEach((a) => { if (a.playState === "paused") a.play(); });
    };
  }, [on]);
}
