/** Đường đua on the projector: one picture from the marks to the last one over the line, always moving. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { RaceHostView } from "@harre/core";
import { STUMBLE_S } from "@harre/core/modes/race/pace.js";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { useField, type Field } from "../../net/strides";
import { hallBus } from "../hall/bus";
import { Live, useWide3D } from "../live/Live";
import { level } from "../motion";
import { shortNames } from "../names";
import { Scene } from "../Screens";
import s from "./race.module.css";
export { RaceLobby } from "./Lobby";
export { Camera } from "./Camera";

/** the flat track: every lane is the whole way, so everybody is always in the picture */
function Lanes({ v, field, now }: { v: RaceHostView; field: Field; now: () => number }) {
  const box = useRef<HTMLOListElement>(null);
  const names = useMemo(() => shortNames(v.runners), [v.runners]);
  useEffect(() => {
    const el = box.current!, li = new Map([...el.children].map((x) => [(x as HTMLElement).dataset.id!, x as HTMLElement]));
    let raf = 0, told = 0;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      const tell = time - told > 300;
      if (tell) told = time;
      for (const { r, x, place } of field.now(now())) {
        const lane = li.get(r.id);
        if (!lane) continue;
        const k = Math.min(1, x / field.track);
        (lane.firstElementChild as HTMLElement).style.setProperty("--x", k.toFixed(4));
        if (!tell) continue;
        lane.toggleAttribute("data-first", v.phase === "open" && place === 1);
        lane.dataset.pos = String(Math.round(100 * k));
        lane.toggleAttribute("data-flip", k > 0.55);
        lane.querySelector("b")!.textContent = v.phase === "intro" ? "" : String(place);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [field, now, v.phase]);
  return (
    <ol ref={box} className={s.track} data-testid="track" data-no-clip aria-label={t("race.track")}>
      {v.runners.map((r, i) => (
        <li key={r.id} data-id={r.id} className={s.lane} data-done={r.done !== null || undefined} style={{ "--rc": `var(--c${(i % 6) + 1})` } as CSSProperties}>
          <span className={s.runner} data-run={level() === "off" || undefined}><Avatar id={r.id} bust className={s.dot} /><span className={s.name}><b />{names.get(r.id)}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** faces of those who cheer, for a moment at the lower edge */
function Fans({ v }: { v: RaceHostView }) {
  const [list, set] = useState<{ key: number; id: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const off = hallBus.on((m) => {
      if (m.t !== "emote") return;
      const key = n++;
      set((l) => [...l.filter((x) => x.id !== m.id), { key, id: m.id }].slice(-10));
      timers.add(setTimeout(() => set((l) => l.filter((x) => x.key !== key)), 2400));
    });
    return () => { off(); timers.forEach(clearTimeout); };
  }, [v.code]);
  return <div className={s.fans} aria-hidden>{list.map((x) => <Avatar key={x.key} id={x.id} bust mood="laugh" />)}</div>;
}

/** all eight on the whole way, in a thin strip at the edge: nobody is lost when the leader is far ahead */
function Strip({ v, field, now }: { v: RaceHostView; field: Field; now: () => number }) {
  const box = useRef<HTMLOListElement>(null);
  const names = useMemo(() => shortNames(v.runners), [v.runners]);
  useEffect(() => {
    let raf = 0, last = 0, lead = "", next = "", since = 0;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      if (time - last < 60) return;
      last = time;
      const rows = field.now(now()), first = rows[0]?.r.id ?? "";
      if (first !== next) (next = first), (since = time);
      if (time - since > 800) lead = next;
      for (const [i, { r, x }] of rows.entries()) {
        const el = box.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(r.id)}"]`), k = Math.min(1, x / field.track);
        if (!el) continue;
        el.style.setProperty("--x", k.toFixed(4));
        el.style.zIndex = String(20 - i);
        el.toggleAttribute("data-first", v.phase === "open" && r.id === lead);
        el.toggleAttribute("data-trip", r.k.trip && r.done === null && field.at(now()) - r.k.at < STUMBLE_S * 1000);
        el.dataset.pos = String(Math.round(100 * k));
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [field, now, v.phase]);
  return (
    <ol ref={box} className={s.strip} data-wait={v.phase === "intro" || undefined} data-testid="track" data-no-clip aria-label={t("race.track")}>
      {v.runners.map((r, i) => <li key={r.id} data-id={r.id} style={{ "--rc": `var(--c${(i % 6) + 1})` } as CSSProperties}><Avatar id={r.id} bust className={s.head} /><span className={s.read}>{names.get(r.id)}</span></li>)}
    </ol>
  );
}

export function RaceStage({ v, now }: { v: RaceHostView; now: () => number }) {
  const field = useField(v);
  const [three, onReady] = useWide3D();
  const key = `${v.code}:${v.line.join()}`;
  const scene = useMemo(() => {
    const on = new Set(v.runners.map((r) => r.id));
    return { key, field, now, code: (id: string) => v.players.find((p) => p.id === id)?.avatar ?? "", others: v.players.filter((p) => !on.has(p.id) && p.connected) };
  }, [field]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = v.phase === "intro" ? t("race.ready") : v.pausedAt !== null ? t("race.paused") : "";
  if (three)
    return (
      <>
        <Scene />
        <Live kind="race" state={scene} area="[data-pitch]" flat={null} onReady={onReady} />
        <Stage fluid bg={false}>
          {title && <h1 className={s.plate}>{title}</h1>}
          <div data-pitch className={s.pitch} />
          <Strip v={v} field={field} now={now} />
        </Stage>
      </>
    );
  return (
    <Stage fluid>
      <h1 className={s.title}>{title || t("mode.race.name")}</h1>
      <Lanes v={v} field={field} now={now} />
      <Fans v={v} />
    </Stage>
  );
}
