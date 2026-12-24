/** The hall without 3D: its picture, and portraits that glide to where they are sent. Same places and rules as the scene. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EMOTES, HALL, heightAt, PICTURE, toPicture, type Emote, type HallHost } from "@harre/core";
import { Avatar } from "../../ui/Avatar";
import { hallBus, isDance } from "./bus";
import { Plan } from "./plan";
import type { Pupil } from "./HallStage";
import s from "./hall.module.css";

/** one frame of emotes.webp */
export const emoteAt = (e: Emote) => `${(EMOTES.indexOf(e) / (EMOTES.length - 1)) * 100}% 0`;
const SHORT_MS = 2200;

export function FlatHall({ state, names, onPick }: { state: { players: readonly Pupil[]; hall: HallHost }; names: Map<string, string>; onPick: (id: string) => void }) {
  const plan = useRef<Plan>(null);
  plan.current ??= new Plan();
  const p = plan.current;
  const [does, setDoes] = useState<Record<string, Emote>>(() => Object.fromEntries([...hallBus.asked].flatMap(([id, a]) => (a.emote ? [[id, a.emote]] : []))));
  const [, draw] = useState(0);
  const here = new Set(state.players.map((x) => x.id));
  for (const id of [...p.flock.all.keys()]) if (!here.has(id)) p.remove(id);
  for (const x of state.players) if (!p.flock.all.has(x.id)) p.add(x.id);
  p.hall(state.hall, true);
  useEffect(() => {
    const timers = new Set<number>();
    const off = hallBus.on((m) => {
      if (!p.flock.all.has(m.id)) return;
      if (m.t === "go") {
        if (!p.go(m.id, m.x, m.z)) return;
        setDoes(({ [m.id]: _, ...rest }) => rest);
        draw((n) => n + 1);
        return;
      }
      setDoes((d) => ({ ...d, [m.id]: m.emote }));
      if (!isDance(m.emote)) {
        const id = window.setTimeout(() => (timers.delete(id), setDoes((d) => { if (d[m.id] !== m.emote) return d; const { [m.id]: _, ...rest } = d; return rest; })), SHORT_MS);
        timers.add(id);
      }
    });
    return () => { off(); timers.forEach(clearTimeout); p.keep(); };
  }, [p]);
  // the picture keeps its shape inside the area it gets
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!.parentElement!, fit = () => setW(Math.min(el.clientWidth, (el.clientHeight * PICTURE.w) / PICTURE.h));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { seated, hands, speakers } = state.hall, n = state.players.length;
  const size = Math.max(28, Math.min(w * (seated || n > 24 ? 0.052 : n > 12 ? 0.066 : 0.085), 110));
  return (
    <div ref={box} className={s.flat} style={{ width: w, height: (w * PICTURE.h) / PICTURE.w, ["--s" as string]: `${size}px` }} data-testid="flat-hall">
      <i className={s.pic} />
      {state.players.map((x) => {
        const o = p.flock.all.get(x.id)!, q = toPicture(o.to.x, o.to.z, heightAt(HALL, o.to.x, o.to.z)), e = seated && does[x.id] !== "clap" ? undefined : does[x.id];
        return (
          <button key={x.id} type="button" className={s.head} data-person={x.id} data-off={!x.connected || undefined} data-hand={hands.includes(x.id) || undefined} data-mic={speakers.includes(x.id) || undefined} tabIndex={seated ? 0 : -1} onClick={() => onPick(x.id)}
            style={{ transform: `translate(${(q.u * w).toFixed(1)}px,${(q.v * ((w * PICTURE.h) / PICTURE.w)).toFixed(1)}px)`, zIndex: Math.round(q.v * 100) }}>
            <Avatar code={x.avatar} bust mood={e ? "laugh" : "smile"} className={s.face} />
            <span>{names.get(x.id)}</span>
            {e && <i className={s.does} style={{ backgroundPosition: emoteAt(e) }} />}
          </button>
        );
      })}
    </div>
  );
}
