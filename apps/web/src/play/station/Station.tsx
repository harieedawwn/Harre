/** One player's room: 3D when the phone can, flat when it cannot; both on the same desk, so nothing is lost in between. Lazy. */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { calmOnPhone } from "./calm";
import { Desk, type StationRoom } from "./desk";
import { Card, Clock, Count, Edge, Notes, useDesk, Wishes } from "./Hud";
import { sounds } from "./sound";
import s from "./station.module.css";
import type { World } from "./world";

const Flat = lazy(() => import("./Flat"));
/** asked once: a phone without WebGL 2 does not even fetch the 3D part */
let gl: boolean | null = null;
const can3d = () => { if (gl === null) { const x = document.createElement("canvas").getContext("webgl2"); gl = !!x; x?.getExtension("WEBGL_lose_context")?.loseContext(); } return gl; };
/** loads what the rooms need, while the teams still name their shops */
export const warm = (guests = false) => Promise.all([can3d() ? import("./room3d").then((m) => m.warm(guests)) : null, import("./Flat")]).then(() => undefined, () => undefined);

export interface StationProps { room: StationRoom; flat?: boolean; test?: number; /** for the test: the desk and the picture */ onDesk?: (d: Desk) => void; onWorld?: (w: World | null) => void }
export default function Station({ room, flat: forced, test, onDesk, onWorld }: StationProps) {
  const [desk] = useState(() => new Desk(room)), [flat, setFlat] = useState(() => !!forced || !can3d()), [world, setWorld] = useState<World | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { onDesk?.(desk); const off = sounds(desk); return () => { off(); }; }, [desk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (flat) return;
    let w: World | null = null, dead = false;
    const lost = () => { if (!dead) { setWorld(null); onWorld?.(null); setFlat(true); } };
    void import("./room3d").then(({ room3d }) => room3d(box.current!, desk, { lost, test })).then(async (x) => { if (dead) return x.dispose(); w = x; await x.open(); if (!dead) { setWorld(x); onWorld?.(x); } }).catch(lost);
    return () => { dead = true; w?.dispose(); desk.under = desk.above = true; };
  }, [desk, flat]); // eslint-disable-line react-hooks/exhaustive-deps
  // a question or an order must show at once, whatever the picture does
  useDesk(desk);
  const giao = room.station === "giao", pins = useRef<(HTMLElement | null)[]>([]), digits = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => { if (!world) return; world.pins.length = 0; if (giao) pins.current.forEach((el, k) => el && world.pins.push({ el, at: world.spotOf("seat", k) })); digits.current.forEach((el, k) => el && world.pins.push({ el, at: world.spotOf("digit", k) })); }, [world, giao]);
  const shop = desk.shop();
  return (
    <div className={s.station} data-testid="station" data-room={room.station} data-look={flat ? "flat" : world ? "3d" : "wait"} data-calm={calmOnPhone() || undefined} data-ask={desk.gate ? "" : undefined}>
      <div ref={box} className={s.view} />
      {flat && <Suspense fallback={null}><Flat desk={desk} /></Suspense>}
      {giao && !flat ? <Wishes desk={desk} pin={(k, el) => { pins.current[k] = el; }} /> : !giao && <Notes desk={desk} />}
      {room.station === "pha" && !flat && [0, 1, 2, 3].map((i) => <b key={i} ref={(el) => { digits.current[i] = el; }} className={s.digit} data-testid="digit">{desk.stock(i)}</b>)}
      <Clock desk={desk} /><Count shop={shop} />
      <Card desk={desk} />
      <Edge desk={desk} />
    </div>
  );
}
