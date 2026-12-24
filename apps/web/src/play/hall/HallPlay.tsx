/**
 * The phone in the hall: a tap on the picture sends the figure there, a row of dances and gestures, or, while the class sits
 * and listens, only a hand to raise and clapping. Lazy. Nothing is sent while nobody taps (pace.ts keeps the bill small).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { HallMe } from "@harre/core";
import { EMOTES, GO_GAP_MS, Pace, type Emote } from "@harre/core/modes/hall/pace.js";
import { fromPicture, PICTURE } from "@harre/core/modes/hall/map.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import ps from "../play.module.css";
import s from "./hall.module.css";

type Move = { t: "go"; x: number; z: number } | { t: "emote"; id: Emote };
interface Props { me: { id: string; avatar: string }; hall?: HallMe; send: (m: object) => void; onWear: () => void; children: ReactNode }
/** own place, also after a reload: the server tells only the projector */
const key = (id: string) => `harre.hall.${id}`;
const last = (id: string): { u: number; v: number } | null => { try { return JSON.parse(sessionStorage.getItem(key(id)) ?? "null") as { u: number; v: number } | null; } catch { return null; } };

export default function HallPlay({ me, hall, send, onWear, children }: Props) {
  const pace = useMemo(() => new Pace<Move>(), []);
  const timer = useRef(0);
  const flush = () => {
    clearTimeout(timer.current);
    const { send: out, again } = pace.due(performance.now());
    out.forEach(send);
    if (again !== null) timer.current = window.setTimeout(flush, again + 5);
  };
  const say = (m: Move) => { pace.put(m); flush(); };
  useEffect(() => () => clearTimeout(timer.current), []);
  // sitting down ends everything that was still waiting to go out
  useEffect(() => { if (hall) pace.clear(); }, [!!hall]); // eslint-disable-line react-hooks/exhaustive-deps

  const [at, setAt] = useState(() => last(me.id));
  const [does, setDoes] = useState<Emote | null>(null);
  const [ring, setRing] = useState(0);
  const [hand, setHand] = useState(hall?.hand ?? false);
  const [rest, setRest] = useState(false);
  useEffect(() => setHand(hall?.hand ?? false), [hall?.hand]);
  const go = (e: PointerEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), u = (e.clientX - b.left) / b.width, v = (e.clientY - b.top) / b.height;
    const p = { u: Math.min(0.96, Math.max(0.04, u)), v: Math.min(0.97, Math.max(0.2, v)) };
    setAt(p);
    setRing((n) => n + 1);
    setDoes(null);
    try { sessionStorage.setItem(key(me.id), JSON.stringify(p)); } catch { /* no storage */ }
    say({ t: "go", ...fromPicture(p.u, p.v) });
  };
  /** the same by keyboard */
  const walk = (dx: number, dz: number) => {
    const o = at ?? { u: 0.5, v: 0.62 }, p = { u: Math.min(0.96, Math.max(0.04, o.u + dx)), v: Math.min(0.97, Math.max(0.2, o.v + dz)) };
    setAt(p);
    setDoes(null);
    say({ t: "go", ...fromPicture(p.u, p.v) });
  };
  const emote = (id: Emote) => {
    setDoes(id);
    if (!hall) return say({ t: "emote", id });
    // seated: only clapping
    say({ t: "emote", id: "clap" });
  };

  if (hall)
    return (
      <div className={s.quiet} data-testid="hall-quiet">
        <p className={ps.pts}>{t(hall.mic ? "hall.mic" : "hall.listen")}</p>
        <Avatar code={me.avatar} mood={hall.mic || hand ? "laugh" : "smile"} className={ps.me3d} />
        <div className={s.two}>
          {!hall.mic && (
            <button type="button" className={s.big} aria-pressed={hand} disabled={rest} onClick={() => {
              setHand(!hand);
              setRest(true); // a hand going up and down is saved every time
              setTimeout(() => setRest(false), GO_GAP_MS);
              send({ t: "hand", up: !hand });
            }}>{t(hand ? "hall.lower" : "hall.raise")}</button>
          )}
          <button type="button" className={s.big} onClick={() => emote("clap")}>{t("hall.emote.clap")}</button>
        </div>
      </div>
    );
  return (
    <div className={s.hall} data-testid="hall-play">
      <div className={s.head}><div>{children}</div><button type="button" className={s.wear} onClick={onWear}>{t("hall.wear")}</button></div>
      <div className={s.mapBox}>
        <button type="button" className={s.map} style={{ aspectRatio: `${PICTURE.w} / ${PICTURE.h}`, ["--ar" as string]: PICTURE.w / PICTURE.h }} aria-label={t("hall.map")} data-testid="hall-map" onPointerDown={go}
          onKeyDown={(e) => { const k = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (k) { e.preventDefault(); walk(k[0]!, k[1]!); } }}>
          <i className={s.pic} />
          <span className={s.me} style={{ left: `${(at?.u ?? 0.5) * 100}%`, top: `${(at?.v ?? 0.62) * 100}%` }}>
            {ring > 0 && <i key={ring} className={s.ring} />}
            <Avatar code={me.avatar} bust mood={does ? "laugh" : "smile"} className={s.face} />
          </span>
        </button>
      </div>
      <div className={s.emotes}>
        {EMOTES.map((id, i) => (
          <button key={id} type="button" data-emote={id} aria-label={t(`hall.emote.${id}`)} aria-pressed={does === id && i < 8} onClick={() => emote(id)}>
            <i style={{ backgroundPosition: `${(i / (EMOTES.length - 1)) * 100}% 0` }} />
          </button>
        ))}
      </div>
    </div>
  );
}
