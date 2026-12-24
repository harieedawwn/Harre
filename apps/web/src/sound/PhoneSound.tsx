import { useEffect, useRef } from "react";
import type { AnyPlayerView, You } from "@harre/core";
import { t } from "../text/t";
import { useSound } from "./prefs";
import s from "./sound.module.css";

/** Phone: speaker button (muted at first) and the few phone sounds. The engine and the files load only once it is on. */
export default function PhoneSound({ view, you }: { view: AnyPlayerView | null; you: You | null }) {
  const [p, set] = useSound();
  const prev = useRef<AnyPlayerView | null>(null);
  const cur = useRef(view);
  cur.current = view;

  useEffect(() => {
    if (!p.on) return;
    let off = () => {}, dead = false;
    void import("./engine").then(({ sfx }) => {
      if (dead) return;
      void sfx.load("phone");
      const v = () => cur.current;
      const building = () => { const q = v(); return !!q && "question" in q && !!q.question && "type" in q.question && (q.question.type === "multi" || q.question.type === "order"); };
      const down = (e: Event) => {
        const el = e.target as Element | null;
        if (el?.closest?.("[data-pad]:enabled")) {
          sfx.play("ph.tap");
          if (!building()) sfx.play("ph.lock", { delay: 0.1 });
        }
      };
      const submit = (e: Event) => {
        const b = (e.target as Element | null)?.closest?.("button:enabled");
        if (b && !b.closest("[data-pad],[data-sound],[data-leave]") && v()?.phase === "open") sfx.play("ph.lock");
      };
      addEventListener("pointerdown", down, true);
      addEventListener("click", submit, true);
      off = () => { removeEventListener("pointerdown", down, true); removeEventListener("click", submit, true); };
    });
    return () => { dead = true; off(); };
  }, [p.on]);

  useEffect(() => {
    const before = prev.current;
    if (!view) return;
    // the personal result can arrive a moment after the board
    const waiting = view.phase === "board" && "you" in view && !(you ?? view.you);
    if (!waiting) prev.current = view;
    if (p.on) void Promise.all([import("./engine"), import("./viewCues")]).then(([{ sfx }, { phoneCues }]) => phoneCues(before, view, you).forEach(({ id, ...o }) => sfx.play(id, o)));
  }, [view, you, p.on]);

  return (
    <button
      type="button" data-sound className={s.btn} aria-pressed={p.on} aria-label={t("settings.sound")}
      onClick={() => {
        const on = !p.on;
        set({ on });
        if (on) void import("./engine").then(async ({ sfx }) => { sfx.wake(); await sfx.load("phone"); sfx.play("ph.ok"); }); // hear that it works
      }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
        {p.on ? <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
      </svg>
    </button>
  );
}
