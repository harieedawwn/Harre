/** The hall without 3D: its picture, and portraits that glide to where they are sent. Same places and rules as the scene. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EMOTES, HALL, heightAt, PICTURE, toPicture, type Emote, type HallHost } from "@harre/core";
import { Avatar } from "../../ui/Avatar";
import { hallBus, isDance, type HallView } from "./bus";
import { MAX_ZOOM } from "./zoom";
import { Plan } from "./plan";
import type { Pupil } from "./HallStage";
import s from "./hall.module.css";

/** one frame of emotes.webp */
export const emoteAt = (e: Emote) => `${(EMOTES.indexOf(e) / (EMOTES.length - 1)) * 100}% 0`;
const SHORT_MS = 2200;

/** names that would cover each other move apart, at most a line or so */
function apart(l: { x: number; y: number; w: number; h: number; dx: number; dy: number }[], width: number) {
  for (let it = 0; it < 24; it++) {
    let moved = false;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i]!, b = l[j]!, ex = a.x + a.dx - b.x - b.dx, ey = a.y + a.dy - b.y - b.dy, ox = (a.w + b.w) / 2 + 2 - Math.abs(ex), oy = (a.h + b.h) / 2 + 1 - Math.abs(ey);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      if (oy < ox) { const s = (Math.sign(ey) || (i % 2 ? 1 : -1)) * oy * 0.5; a.dy += s; b.dy -= s; } else { const s = (Math.sign(ex) || 1) * ox * 0.5; a.dx += s; b.dx -= s; }
    }
    for (const a of l) {
      a.dy = Math.max(-a.h * 2.2, Math.min(a.h * 2.2, a.dy));
      a.dx = Math.max(a.w / 2 - a.x, Math.min(width - a.w / 2 - a.x, Math.max(-a.w, Math.min(a.w, a.dx))));
    }
    if (!moved) return;
  }
}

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
      if (m.t === "turn" || !p.flock.all.has(m.id)) return;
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
  const look = useRef({ s: 1, x: 0, y: 0 });
  useEffect(() => {
    const el = box.current!, l = look.current, around = el.parentElement!;
    const unit = () => around.getBoundingClientRect().width / around.offsetWidth || 1; // the stage itself is scaled to the window
    const put = (direct = false) => {
      // the picture always covers its own place
      l.x = Math.min(0, Math.max(el.offsetWidth * (1 - l.s), l.x));
      l.y = Math.min(0, Math.max(el.offsetHeight * (1 - l.s), l.y));
      el.style.transitionDuration = direct ? "0s" : "";
      el.style.transform = l.s > 1 ? `translate(${l.x}px,${l.y}px) scale(${l.s})` : "";
    };
    const view: HallView = {
      zoom(x, y, k, direct) {
        const b = around.getBoundingClientRect(), u = unit(), s = Math.min(MAX_ZOOM, Math.max(1, l.s * k)), q = s / l.s;
        const px = (x - b.left) / u - el.offsetLeft, py = (y - b.top) / u - el.offsetTop;
        Object.assign(l, { s, x: px - (px - l.x) * q, y: py - (py - l.y) * q });
        put(direct);
      },
      pan(dx, dy) {
        l.x += dx / unit();
        l.y += dy / unit();
        put(true);
      },
      reset() {
        Object.assign(l, { s: 1, x: 0, y: 0 });
        put();
      },
    };
    hallBus.view = view;
    return () => { if (hallBus.view === view) hallBus.view = null; };
  }, []);
  const { seated, hands, speakers } = state.hall, n = state.players.length;
  const size = Math.max(28, Math.min(w * (seated || n > 24 ? 0.058 : n > 12 ? 0.07 : 0.085), 110));
  const h = (w * PICTURE.h) / PICTURE.w, font = Math.max(12, size * 0.22);
  const spots = state.players.map((x) => { const o = p.flock.all.get(x.id)!, q = toPicture(o.to.x, o.to.z, heightAt(HALL, o.to.x, o.to.z)); return { x: q.u * w, y: q.v * h, w: Math.min(names.get(x.id)?.length ?? 1, n > 24 ? 9 : 40) * font * 0.56 + font, h: font * 1.5, dx: 0, dy: 0 }; });
  apart(spots, w);
  return (
    <div ref={box} className={s.flat} data-many={n > 24 || undefined} style={{ width: w, height: h, ["--s" as string]: `${size}px` }} data-testid="flat-hall">
      <i className={s.pic} />
      {state.players.map((x, i) => {
        const q = spots[i]!, e = seated && does[x.id] !== "clap" ? undefined : does[x.id];
        return (
          <button key={x.id} type="button" className={s.head} data-person={x.id} data-off={!x.connected || undefined} data-hand={hands.includes(x.id) || undefined} data-mic={speakers.includes(x.id) || undefined} tabIndex={seated ? 0 : -1} onClick={() => onPick(x.id)}
            style={{ transform: `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`, zIndex: Math.round((q.y / (h || 1)) * 100), ["--lx" as string]: `${q.dx.toFixed(0)}px`, ["--ly" as string]: `${q.dy.toFixed(0)}px` }}>
            <Avatar code={x.avatar} bust mood={e ? "laugh" : "smile"} className={s.face} />
            <span>{names.get(x.id)}</span>
            {e && <i className={s.does} style={{ backgroundPosition: emoteAt(e) }} />}
          </button>
        );
      })}
    </div>
  );
}
