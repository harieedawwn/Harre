/** A rare moment (HostView.moment.rare): fills the screen between the question and the board, then leaves by itself. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { HostView, Moment } from "@harre/core";
import { t, type TextKey } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { Live, use3D } from "../live/Live";
import type { MomentState, RareKind } from "../live/moment";
import { Crowd, Scene } from "../Screens";
import s from "./rare.module.css";

/** ms on screen once the picture is there, and the longest wait for the scene: after that the flat picture plays instead */
const SHOW = 3000, WAIT = 5000;

/** the name as called in class, one word per line: "Gia / Huy"; longer when two people share it */
export function lines(name: string, all: readonly { name: string }[]): string[] {
  const w = name.trim().split(/\s+/);
  for (let k = Math.min(2, w.length); k < w.length; k++) {
    const tail = w.slice(-k).join(" ");
    if (all.filter((p) => p.name.trim().endsWith(tail)).length < 2) return w.slice(-k);
  }
  return w.length > 3 ? [w.slice(0, -2).join(" "), ...w.slice(-2)] : w;
}

export function Rare({ v, m, onDone }: { v: Pick<HostView, "players">; m: Moment; onDone: () => void }) {
  const kind = m.id as RareKind;
  const root = useRef<HTMLDivElement>(null);
  const [three, onReady] = use3D();
  const [go, setGo] = useState(!three);
  const done = useRef(onDone);
  done.current = onDone;
  const who = useMemo(() => {
    const by = (id?: string) => v.players.filter((p) => p.id === id);
    const list = kind === "allRight" ? v.players.filter((p) => p.connected).slice(0, 60) : kind === "noneRight" ? v.players.filter((p) => p.connected).slice(0, 5) : [...by(m.playerId), ...by(m.rivalId)];
    return list.map((p) => ({ id: p.id, code: p.avatar, name: p.name }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const state = useMemo<MomentState>(() => ({ id: kind, who }), [kind, who]);
  useEffect(() => {
    const id = setTimeout(() => (go ? done.current() : (onReady(false), setGo(true))), go ? SHOW : WAIT);
    return () => clearTimeout(id);
  }, [go]);
  useRefit(root, () => root.current?.querySelectorAll<HTMLElement>("[data-big]").forEach((el) => fitText(el, el.clientHeight, 340, 48)), [m]);

  const big = (name: string, side?: string) => (
    <div className={s.big} data-big data-fit data-side={side}>{lines(name, v.players).map((x, i) => <span key={i} style={{ ["--i" as string]: i }}>{x}</span>)}</div>
  );
  const line = t(`rare.${kind}` as TextKey, { n: m.n ?? 0 });
  return (
    <div className={s.rare} data-testid="rare" data-kind={kind} data-go={go || undefined}>
      <Scene />
      {three && <i className={s.dim} />}
      <Stage fluid bg={false}>
        <div ref={root} className={s.root} data-no-clip>
          {m.name && big(m.name, kind === "close" ? "a" : undefined)}
          {m.rival && big(m.rival, "b")}
          <h1 className={s.line}>{line}{kind === "noneRight" && <small>{t("rare.noneRightSub")}</small>}</h1>
          <div className={s.fig} data-rare-fig>
            {!three && (kind === "allRight" ? <Crowd players={v.players} className={s.all} /> : who.map((p) => <Avatar key={p.id} code={p.code} mood={kind === "noneRight" ? "smile" : "laugh"} />))}
          </div>
        </div>
      </Stage>
      {three && <Live kind="moment" state={state} area="[data-rare-fig]" flat={null} onReady={(ok) => { onReady(ok); setGo(true); }} />}
      {kind === "allRight" && <><i className={s.frame} /><i className={s.flash} /></>}
    </div>
  );
}
