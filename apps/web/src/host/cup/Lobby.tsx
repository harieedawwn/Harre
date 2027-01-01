/** The lobby of the duels: the class waits in the hall, the drawn fly over into the line of pairs; the settings stand below it. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { firstDuels, forecast, keepFor, type CupConfig, type CupHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { HallStage } from "../hall/HallStage";
import { warm3D } from "../live/Live";
import { shortNames } from "../names";
import { kOf, level, loadGsap } from "../motion";
import { headCount, JoinCard, Scene } from "../Screens";
import { Switch } from "../shell/Menu";
import { KEEP_FROM, KeepSheet, keptFor, remember, type Level } from "./Keep";
import { usePhotos } from "./Posed";
import { keepLine } from "./tree-motion";
import s from "./cup.module.css";

const KEY = "harre.cup.2";
/** the settings of the last time; `keep` belongs to the quiz (Keep.tsx) */
const kept = (): Partial<CupConfig> => { try { const { keep: _, ...k } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<CupConfig>; return k; } catch { return {}; } };
const MAX = 32;

function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <fieldset className={s.pickRow}>
      <legend>{label}</legend>
      <div>{options.map(([v, name]) => <label key={v}><input type="radio" name={label} checked={v === value} onChange={() => onChange(v)} /><span>{name}</span></label>)}</div>
    </fieldset>
  );
}

export function CupLobby({ v, cmd, quizId }: { v: CupHostView; cmd: (c: object) => void; quizId: string }) {
  usePhotos(v.line.map((id) => [id]), v.code);
  useEffect(() => { warm3D("cup"); void loadGsap(); void import("../../net/math"); }, []);
  // the settings of the last time come back with a new room
  useEffect(() => {
    const k = kept();
    if (Object.entries(k).some(([x, y]) => v.cfg[x as keyof CupConfig] !== y)) cmd({ t: "cupSettings", settings: k });
    const mine = keptFor(v, quizId);
    if (mine && mine.levels.some((l, i) => l !== v.list[i]!.level)) cmd({ t: "cupKeep", levels: mine.levels });
    if (mine && mine.on !== v.cfg.keep) cmd({ t: "cupSettings", settings: { keep: mine.on } });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (x: Partial<CupConfig>) => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...v.cfg, ...x })); } catch { /* storage blocked */ }
    cmd({ t: "cupSettings", settings: x });
  };
  const inside = new Set(v.line), waiting = v.players.filter((p) => !inside.has(p.id));
  const most = Math.min(MAX, v.players.length);
  const [want, setWant] = useState(8);
  const n = Math.max(2, Math.min(want, most));
  const line = (ids: string[]) => cmd({ t: "cupLine", ids });
  const toggle = (id: string) => line(inside.has(id) ? v.line.filter((x) => x !== id) : v.line.length < MAX ? [...v.line, id] : v.line);
  /** fills up to the number; once it is reached, draws everybody anew */
  const draw = () => {
    const base = v.line.length < n ? v.line : [], pool = v.players.filter((p) => p.connected && !base.includes(p.id)).map((p) => p.id);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    line([...base, ...pool.slice(0, n - base.length)]);
  };
  const box = useRef<HTMLDivElement>(null);
  const before = useFlight(box, v.line);
  // the tree picks the portraits up where they stand now
  useLayoutEffect(() => { const el = box.current; return () => keepLine(el); }, []);
  // before the class is in the room, the tree of the number that stands ready
  const people = v.line.length >= 2 ? v.line.length : most >= 2 ? n : want, levels = v.list.map((q) => q.level);
  const [sheet, setSheet] = useState(false);
  const level = (l: Level[]) => { remember(v, quizId, v.cfg.keep, l); cmd({ t: "cupKeep", levels: l }); };
  const keep = (on: boolean) => {
    // nothing is kept yet: the switch would do nothing
    const l = on && !levels.some(Boolean) ? keepFor(v.list, Math.max(people, KEEP_FROM), v.cfg) : levels;
    remember(v, quizId, on, l);
    if (l !== levels) cmd({ t: "cupKeep", levels: l });
    cmd({ t: "cupSettings", settings: { keep: on } });
  };
  const c = v.cfg, name = (id: string) => v.players.find((p) => p.id === id)?.name ?? "";
  const short = shortNames(v.players), shown = (id: string) => (v.line.length > 10 ? (short.get(id) ?? "") : name(id));
  const rows: ReactNode[] = [];
  const fight = firstDuels(v.line.length) * 2 || v.line.length;
  for (let i = 0; i < v.line.length; i += 2) {
    if (i === fight) rows.push(<li key="bye" className={s.byes}>{t("cup.byes")}</li>);
    rows.push(
      <li key={v.line[i]} data-bye={i >= fight || undefined}>
        {[v.line[i], v.line[i + 1]].map((id, k) => id ? (
          <button key={id} type="button" data-line={id} onClick={() => { before(); toggle(id); }} aria-label={t("cup.remove", { name: name(id) })}><Avatar id={id} bust className={s.lineFace} /><span>{shown(id)}</span></button>
        ) : <i key={k} className={s.gap}>{v.line.length === 1 && "?"}</i>)}
      </li>,
    );
  }
  return (
    <div className={s.lobby}>
      <div className={s.hall}>
        <Scene />
        <HallStage players={waiting} hall={v.hall} cmd={cmd} card={<JoinCard code={v.code} count={v.players.length} />} count={headCount(v.players.length, 0)}
          onPick={(id) => { before(); toggle(id); }} empty={v.players.length ? t("cup.allDrawn") : undefined} />
      </div>
      <aside ref={box} className={s.side} data-testid="cup-side">
        <header><h2>{t("cup.fighters")}</h2><b data-testid="cup-count">{v.line.length}</b>{v.line.length > 0 && <button type="button" onClick={() => line([])}>{t("cup.clear")}</button>}</header>
        <ol className={s.line} data-many={rows.length > 5 || undefined} data-testid="cup-line">{rows.length ? rows : <li className={s.none}>{t("cup.lineEmpty")}</li>}</ol>
        <div className={s.draw}>
          <button type="button" aria-label="−" disabled={n <= 2} onClick={() => setWant(n - 1)}>−</button>
          <output aria-label={t("cup.drawN")}>{n}</output>
          <button type="button" aria-label="+" disabled={n + 1 > most} onClick={() => setWant(n + 1)}>+</button>
          <button type="button" className={s.go} data-testid="cup-draw" disabled={v.players.length < 2} onClick={() => { before(); draw(); }}>{t("cup.draw")}</button>
        </div>
        <div className={s.set}>
          <Pick label={t("cup.clock")} value={c.clock} onChange={(clock) => set({ clock })} options={([15, 30, 45, 60, 120, 180] as const).map((x) => [x, x < 60 ? `${x}s` : t("cup.mins", { n: x / 60 })] as const)} />
          <Pick label={t("cup.answer")} value={c.answer} onChange={(answer) => set({ answer })} options={([3, 5, 8] as const).map((x) => [x, `${x}s`] as const)} />
          <Pick label={t("cup.pace")} value={c.pace} onChange={(pace) => set({ pace })} options={[["fast", t("cup.paceFast")], ["mid", t("cup.paceMid")], ["slow", t("cup.paceSlow")]]} />
          <Pick label={t("cup.order")} value={c.turns ? 1 : 0} onChange={(x) => set({ turns: !!x })} options={[[0, t("cup.together")], [1, t("cup.turns")]]} />
          <div className={s.switches}>
            <Switch label={t("cup.toChampion")} on={c.champion} onChange={(champion) => set({ champion })} />
            {c.champion && <Switch label={t("cup.third")} on={c.third} onChange={(third) => set({ third })} />}
            <Switch label={t("cup.minus")} on={c.minus} onChange={(minus) => set({ minus })} />
            <Switch label={t("cup.auto")} on={c.auto} onChange={(auto) => set({ auto })} />
            <Switch label={t("cup.all")} on={c.all} onChange={(all) => set({ all })} />
            {c.champion && <Switch label={t("cup.keep")} on={c.keep} onChange={keep} />}
          </div>
        </div>
        <div className={s.foot}>
          <Fit v={v} people={people} />
          {c.champion && c.keep && <button type="button" data-testid="keep-open" onClick={() => setSheet(true)}>{t("cup.keepOpen")}</button>}
        </div>
      </aside>
      {sheet && <KeepSheet v={v} people={people} onChange={level} close={() => setSheet(false)} fit={<Fit v={v} people={people} />} />}
    </div>
  );
}

/** In one line: is the quiz enough for so many people and these settings? */
function Fit({ v, people }: { v: CupHostView; people: number }) {
  const f = useMemo(() => forecast(v.list, v.list.map((q) => q.level), people, v.cfg), [v.list, v.cfg, people]);
  const left = v.songs ? [t("song.left", { n: v.songs })] : [];
  if (v.fit < 5) return <p>{[t("cup.fitLow", { n: v.fit }), ...left].join(". ")}</p>;
  const often = Math.round(f.asked / v.fit);
  const facts = [t("cup.fit", { n: v.fit }), t("cup.needs", { n: f.need }), ...(v.cfg.keep && v.cfg.champion && people > 2 ? [t("cup.keptFinal", { n: f.final })] : []), ...left.map((x) => x.toLowerCase())];
  return <p data-testid="cup-fit"><b>{!f.again ? t("cup.noRepeat") : often < 2 ? t("cup.someRepeat") : t("cup.repeat", { n: often })}.</b> {facts.join(", ")}.</p>;
}

/** Whoever is new in the line flies there from where they stood in the hall; the others glide to their new place. */
export function useFlight(box: React.RefObject<HTMLElement | null>, line: readonly string[]) {
  const from = useRef(new Map<string, DOMRect>());
  const look = () => {
    from.current.clear();
    document.querySelectorAll<HTMLElement>("[data-person],[data-line]").forEach((el) => from.current.set((el.dataset.person ?? el.dataset.line)!, el.getBoundingClientRect()));
  };
  const key = line.join();
  useLayoutEffect(() => {
    const k = kOf(level());
    if (!k || !from.current.size) return;
    let i = 0;
    box.current?.querySelectorAll<HTMLElement>("[data-line]").forEach((el) => {
      const a = from.current.get(el.dataset.line!), b = el.getBoundingClientRect();
      if (!a) return;
      const face = el.firstElementChild!.getBoundingClientRect(), far = a.right < box.current!.getBoundingClientRect().left || a.bottom < box.current!.getBoundingClientRect().top;
      const x = far ? a.left + a.width / 2 - face.left - face.width / 2 : a.left - b.left, y = far ? a.top - face.top : a.top - b.top;
      if (Math.abs(x) + Math.abs(y) < 1) return;
      el.animate([{ transform: `translate(${x}px,${y}px) scale(${far ? 1.5 : 1})`, zIndex: 5 }, { transform: "none", zIndex: 5 }], { duration: (far ? 620 : 260) * k, delay: far ? i++ * 70 * k : 0, easing: "cubic-bezier(.3,.7,.2,1)", fill: "backwards" });
    });
    from.current.clear();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return look;
}
