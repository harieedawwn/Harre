/**
 * Hide-and-seek on the projector. The 3D world (world.ts, lazy) is the screen; this file holds what sits on it:
 * the join panel, the choices, the counter, the big name. Without WebGL2, or when the GPU gives up, Flat.tsx plays instead.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PickerHostView, PickHistory } from "@harre/core";
import { t } from "../../text/t";
import { level } from "../motion";
import { Qr } from "../Qr";
import { Pile } from "../roster/Pile";
import type { PickGame } from "../roster/Sheet";
import { Ctl, Sec } from "../shell/Shell";
import { Flat } from "./Flat";
import type { PickerWorld } from "./world";
import s from "./picker.module.css";

const HIST = "harre.picker.hist";
const NAMES = "harre.picker.names";
const KEEP = 6;

// ---------- memory (this device = this class) ----------
function read<T>(key: string, or: T): T {
  try {
    const h = JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
    return Array.isArray(h) ? h : or;
  } catch {
    return or;
  }
}
function write(key: string, x: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(x));
  } catch {
    /* private window: play without memory */
  }
}
type Hist = { round: string; names: string[] }[];
export function historyForSeek(): PickHistory {
  const h = read<Hist>(HIST, []);
  const last = h.at(-1)?.names ?? [];
  const recent = [...new Set(h.slice(0, -1).flatMap((r) => r.names))];
  return { recent: recent.slice(0, 200), last: last.slice(0, 20) };
}
function remember(id: string, names: string[]) {
  const h = read<Hist>(HIST, []).filter((r) => r.round !== id);
  h.push({ round: id, names });
  write(HIST, h.slice(-KEEP));
}

interface Props {
  v: PickerHostView;
  cmd: (c: object) => void;
  now: () => number;
  onNew: () => void;
  quizId?: string;
  onGame?: PickGame;
}
const PANEL_U = 452; // width of the lobby panel with its margins, in 1/1600 of the stage

const webgl2 = () => {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
};

export default function PickerHost({ v, cmd, now, onNew, quizId = "", onGame = () => {} }: Props) {
  const [flat, setFlat] = useState(() => new URLSearchParams(location.search).has("flat") || !webgl2());
  const [hero, setHero] = useState(false);
  const [list, setList] = useState(false);
  const caught = v.phase === "caught" || v.phase === "ended" ? (v.caught ?? []) : [];
  useEffect(() => {
    if (v.phase === "caught" && v.caught?.length) remember(`${v.code}:${v.round}:${v.seed}`, v.caught.map((c) => c.name));
  }, [v.phase, v.round, v.caught?.length]);

  const main =
    v.phase === "lobby" ? { text: t("lobby.hostStart"), go: () => cmd({ t: "start" }), off: v.players.length === 0 }
    : v.phase === "hiding" ? { text: t("picker.hostSeek"), go: () => cmd({ t: "seek", history: historyForSeek() }), off: v.hidden === 0 }
    : v.phase === "caught" ? { text: t("picker.hostAgain"), go: () => cmd({ t: "next" }), off: false }
    : v.phase === "ended" ? { text: t("host.newGame"), go: onNew, off: false }
    : null;
  const manualWait = !!v.manual && !hero && (v.phase === "caught" ? v.manual.gone.length < v.manual.count : v.phase === "seeking" && v.manual.cur === null);
  // the close-up shows the newest name; with a manual seeker the earlier ones move to a strip
  const big = v.manual ? caught.slice(-1) : caught;
  const showBand = caught.length > 0 && (!v.manual || hero || flat || v.manual.gone.length >= v.manual.count);
  return (
    <main className={s.root} data-phase={v.phase}>
      {flat ? <Flat v={v} now={now} pick={manualWait || (flat && !!v.manual && v.phase === "caught") ? (slot) => cmd({ t: "seekPick", slot }) : null} />
        : <World v={v} now={now} onLost={() => setFlat(true)} onHero={setHero} onPick={(slot) => cmd({ t: "seekPick", slot })} />}
      <div className={s.ui}>
        {v.phase === "lobby" ? (
          <Panel v={v} cmd={cmd} openList={() => setList(true)} />
        ) : (
          <header className={s.top}>
            <span className={s.pill}>{t("picker.title")}</span>
            {v.phase === "hiding" && <span className={s.count} data-testid="hidden">{t("picker.hidden", { hidden: v.hidden, total: v.connected })}</span>}
            {manualWait && <span className={s.count}>{t("picker.manualPrompt")}</span>}
          </header>
        )}
        {v.phase === "hiding" && v.hidden === 0 && flat && <p className={s.none}>{t("picker.noneHidden")}</p>}
        {v.manual && caught.length > (showBand ? 1 : 0) && (
          <ul className={s.found} data-testid={showBand ? undefined : "caught"}>
            {(showBand ? caught.slice(0, -1) : caught).map((c) => <li key={c.id} data-name={showBand ? undefined : ""}>{c.name}</li>)}
          </ul>
        )}
        {(v.phase === "lobby" || v.phase === "caught" || v.phase === "ended") && <Pile v={v} cmd={cmd} quizId={quizId} onGame={onGame} />}
        {showBand && <Band key={`${v.round}:${big[0]?.id}`} names={big} />}
      </div>
      <Ctl primary={main && { label: main.text, onClick: main.go, disabled: main.off }}>
        {v.phase !== "ended" && v.phase !== "lobby" && <Sec onClick={() => setList(true)}>{t("picker.names")}</Sec>}
        {v.phase === "caught" && <Sec onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("host.newGame")}</Sec>}
      </Ctl>
      {list && <Names v={v} cmd={cmd} close={() => setList(false)} />}
    </main>
  );
}

const ON = ["#fff", "#fff", "var(--on3)", "#fff"];
/** The name fills the screen: sized to its length, never cut. */
function Band({ names }: { names: { id: string; name: string; spot: number }[] }) {
  const longest = Math.max(...names.map((n) => n.name.length));
  const lines = names.length > 2 ? 2 : 1;
  const per = Math.ceil(names.length / lines);
  const size = Math.min(names.length === 1 ? 160 : names.length === 2 ? 104 : 76, 1440 / (longest * 0.74 * per + per * 0.6));
  return (
    <div className={s.band} data-testid="caught" style={{ ["--cc" as string]: `var(--c${(names[0]!.spot % 4) + 1})`, ["--on" as string]: ON[names[0]!.spot % 4] }}>
      <p>{t("picker.found")}</p>
      <div className={s.names} style={{ ["--fs" as string]: size.toFixed(1) }}>
        {names.map((c, i) => <span key={c.id} data-name style={{ ["--i" as string]: i }}>{c.name}</span>)}
      </div>
    </div>
  );
}

function Panel({ v, cmd, openList }: { v: PickerHostView; cmd: (c: object) => void; openList: () => void }) {
  const set = (settings: object) => cmd({ t: "pickerSettings", settings });
  const st = v.settings;
  return (
    <aside className={s.panel}>
      <h1>{t("picker.title")}</h1>
      <div className={s.join}>
        <div className={s.qr}><Qr text={`${location.origin}/#${v.code}`} size={0} /></div>
        <p>{t("lobby.hostJoinAt", { host: location.host })}</p>
        <p className={s.code} data-testid="code">{v.code}</p>
      </div>
      <div className={s.who}>
        <span>{t("lobby.hostPlayerCount", { count: v.players.length })}</span>
        <button className={s.link} onClick={openList}>{t("picker.names")}</button>
        <button className={s.link} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>
      </div>
      <div className={s.maps} role="group" aria-label={t("picker.map")}>
        {(["yard", "home"] as const).map((id) => (
          <button key={id} aria-pressed={st.map === id} onClick={() => set({ map: id })}>
            <img src={`/3d/map/${id}-cover.webp`} alt="" width={320} height={180} />
            <span>{t(id === "yard" ? "picker.mapYard" : "picker.mapHome")}</span>
          </button>
        ))}
      </div>
      <div className={s.opts}>
        <label className={s.wideOpt}>{t("picker.seeker")}
          <select value={st.seeker} onChange={(e) => set({ seeker: e.target.value })}>
            <option value="bot">{t("picker.seekerBot")}</option>
            <option value="manual">{t("picker.seekerManual")}</option>
          </select>
        </label>
        <label>{t("picker.spots")}
          <select value={st.spots} onChange={(e) => set({ spots: Number(e.target.value) })}>
            <option value={0}>{t("picker.spotsAuto")}</option>
            {[6, 7, 8, 9, 10, 11, 12].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>{t("picker.catches")}
          <select value={st.catches} disabled={st.seeker === "manual"} onChange={(e) => set({ catches: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>{t("picker.pace")}
          <select value={st.pace} disabled={st.seeker === "manual"} onChange={(e) => set({ pace: e.target.value })}>
            <option value="fast">{t("picker.paceFast")}</option>
            <option value="cinematic">{t("picker.paceCinematic")}</option>
          </select>
        </label>
      </div>
    </aside>
  );
}

/** Players in the room, and names typed for people without a phone. */
function Names({ v, cmd, close }: { v: PickerHostView; cmd: (c: object) => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(() => {
    const typed = v.players.filter((p) => p.typed).map((p) => p.name);
    return (typed.length ? typed : read<string[]>(NAMES, [])).join("\n");
  });
  useEffect(() => ref.current?.showModal(), []);
  const save = () => {
    const names = text.split("\n").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 60);
    write(NAMES, names);
    cmd({ t: "pickerNames", names });
    close();
  };
  const phones = v.players.filter((p) => !p.typed);
  return (
    <dialog ref={ref} className={s.dialog} data-panel onClose={close} onClick={(e) => e.target === ref.current && close()}>
      <div className={s.sheet}>
        <label>
          <b>{t("picker.addNames")}</b>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} spellCheck={false} />
          <small>{t("picker.namesHint")}</small>
        </label>
        <div className={s.rowBtns}>
          <button className={s.btn} onClick={save}>{t("picker.namesSave")}</button>
          <button className={s.btn2} onClick={close}>{t("picker.close")}</button>
        </div>
        {phones.length > 0 && (
          <ul className={s.people}>
            {phones.map((p) => (
              <li key={p.id} data-offline={!p.connected}>
                <span>{p.name}</span>
                <button className={s.link} onClick={() => cmd({ t: "kick", playerId: p.id })} aria-label={`${t("host.kick")} ${p.name}`}>{t("host.kick")}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}

/** Mounts the 3D world and keeps it in step with the view. */
function World({ v, now, onLost, onHero, onPick }: { v: PickerHostView; now: () => number; onLost: () => void; onHero: (on: boolean) => void; onPick: (slot: number) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const world = useRef<PickerWorld | null>(null);
  const view = useRef(v);
  view.current = v;
  const [ready, setReady] = useState(false);
  const [lv, setLv] = useState(level);
  // the motion setting applies at once: the world is rebuilt from the view
  useEffect(() => {
    const o = new MutationObserver(() => setLv(level()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    let dead = false;
    let w: PickerWorld | null = null;
    const resized = () => w?.reframe();
    void import("./world")
      .then((m) =>
        dead ? null : m.PickerWorld.create(el.current!, tags.current!, view.current, {
          now, onLost, onHero,
          still: lv === "low" || lv === "off",
          frozen: lv === "off",
          perf: new URLSearchParams(location.search).has("perf"),
          css: { name: s.tag!, spot: s.num!, bubble: s.bubble! },
          text: { counting: t("picker.counting") },
          dark: (on) => dark.current?.toggleAttribute("data-on", on),
          panel: () => {
            const { clientWidth: w, clientHeight: h } = el.current ?? document.body;
            return (PANEL_U * Math.min(w / 1600, h / 900)) / w;
          },
        }),
      )
      .then((x) => {
        if (!x) return;
        if (dead) return x.dispose();
        w = world.current = x;
        x.sync(view.current);
        (window as unknown as { __picker?: PickerWorld }).__picker = x;
        addEventListener("resize", resized);
        setReady(true);
      })
      .catch((e: unknown) => {
        console.warn("3D unavailable", e);
        if (!dead) onLost();
      });
    return () => {
      dead = true;
      dark.current?.removeAttribute("data-on");
      removeEventListener("resize", resized);
      world.current = null;
      w?.dispose();
    };
  }, [lv]);
  useEffect(() => world.current?.sync(v), [v]);
  const at = useCallback((e: React.PointerEvent) => {
    const r = el.current!.getBoundingClientRect();
    return world.current?.slotAt(e.clientX - r.left, e.clientY - r.top) ?? null;
  }, []);
  const manual = !!v.manual;
  const handlers = useMemo(() => (manual ? {
    onPointerMove: (e: React.PointerEvent) => { const i = at(e); world.current?.point(i); el.current!.style.cursor = i === null ? "" : "pointer"; },
    onPointerUp: (e: React.PointerEvent) => { const i = at(e); if (i !== null) onPick(i); },
  } : {}), [manual]);
  return (
    <div className={s.world} data-ready={ready} {...handlers}>
      <div ref={el} className={s.canvas} />
      <div ref={dark} className={s.dark} data-testid="dark" />
      <div ref={tags} className={s.tags} aria-hidden="true" />
    </div>
  );
}
