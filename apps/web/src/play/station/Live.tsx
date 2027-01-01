/** The stations on the line to the room: the view, the frames `shop` and `judged`, and what the hands send (docs/spec/protocol.md "tea"). */
import { useEffect, useRef, useState } from "react";
import type { TeaPlayerView, TeaShop, TugAsk } from "@harre/core";
import { teaBus } from "../../net/shops";
import { t } from "../../text/t";
import { ready } from "../ask/text";
import { tugBus } from "../tug/bus";
import type { Desk, RoomEvent, StationRoom } from "./desk";
import Station from "./Station";
import s from "./station.module.css";
import type { World } from "./world";

interface Props { view: TeaPlayerView; now: () => number; send: (m: object) => void }
interface Line extends StationRoom { view(v: TeaPlayerView): void; open(): () => void }

function line(first: TeaPlayerView, p: { current: Props }): Line {
  let v = first, shop: TeaShop = first.shop!, did = first.did, ask: TugAsk | null = first.run?.ask ?? null;
  const ears = new Set<(e: RoomEvent) => void>(), tell = (e: RoomEvent) => ears.forEach((f) => f(e)), css = getComputedStyle(document.documentElement);
  const load = () => { if (ask) ready(v.pack, [ask.prompt, ...ask.choices.map((c) => c.text)], [ask.media, ...ask.choices.map((c) => c.image), ...(ask.ahead ?? [])]); };
  const hear = (m: ReturnType<typeof teaBus.since>[number]) => { if (m.t === "shop") { shop = m.shop; did = m.did ?? did; tell({ t: "shop", ...(m.no ? { no: m.no } : {}) }); } };
  load();
  return {
    station: first.team!.station!, clear: first.cfg.clear, avatar: first.me.avatar, h: Number(css.getPropertyValue("--h")), c: Number(css.getPropertyValue("--c")), pack: first.pack, len: first.closesAt - first.openAt,
    shop: () => shop, did: () => did, ask: () => ask,
    now: () => (v.pausedAt ?? p.current.now()) - v.openAt,
    running: () => v.phase === "open" && v.pausedAt === null && !v.away && p.current.now() < v.closesAt,
    send: (n, d) => p.current.send({ t: "tea", n, do: d }),
    answer: (n, value, elapsed) => p.current.send({ t: "answer", qid: String(n), value, elapsed }),
    on: (f) => { ears.add(f); return () => void ears.delete(f); },
    view(next) { v = next; shop = next.shop!; did = next.did; ask = next.run?.ask ?? null; load(); tell({ t: "view", ...(next.run?.was ? { was: next.run.was } : {}) }); teaBus.since().forEach(hear); },
    open() {
      teaBus.since().forEach(hear);
      const off = [teaBus.on(hear), tugBus.on((m) => {
        if (m.t === "judged") { ask = m.next; load(); tell({ t: "judged", n: m.n, ok: m.ok, ...(m.key ? { key: m.key } : {}) }); } else if (m.t === "rejected") tell({ t: "rejected", qid: m.qid });
      })];
      return () => off.forEach((f) => f());
    },
  };
}

/** on the test page /thu a hand of its own may play here (host/lab/auto.ts) */
export interface Lab { station?: (desk: Desk | null, world: World | null) => void }
const lab = (desk: Desk | null, world: World | null) => { if (parent !== window) try { (parent as Lab).station?.(desk, world); } catch { /* inside somebody else's page */ } };

export default function Live(p: Props) {
  const last = useRef(p); last.current = p;
  const [room] = useState(() => line(p.view, last)), seen = useRef(p.view), desk = useRef<Desk | null>(null);
  useEffect(() => () => lab(null, null), []);
  useEffect(() => room.open(), [room]);
  useEffect(() => { if (seen.current !== p.view) { seen.current = p.view; room.view(p.view); } }, [room, p.view]);
  const stop = p.view.pausedAt !== null || !!p.view.away;
  return (
    <div className={s.live}>
      <Station room={room} onDesk={(d) => lab((desk.current = d), null)} onWorld={(w) => lab(desk.current, w)} />
      {(stop || p.view.phase === "enter") && <p className={s.stop} role="status">{t(stop ? "tea.paused" : "tea.soon")}</p>}
    </div>
  );
}
