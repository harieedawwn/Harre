/** Group splitter on the projector: pick who, how many teams, deal; teams fill in colour and names stagger in. Lazy-loaded. */
import { useEffect, useMemo, useRef, useState } from "react";
import { teamColorVar, type SplitHostView, type SplitParams } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { kOf, level, loadGsap } from "../motion";
import { Qr } from "../Qr";
import hs from "../host.module.css";
import s from "./split.module.css";

const MANUAL = "harre.split.manual";
const readManual = () => {
  try { return localStorage.getItem(MANUAL) ?? ""; } catch { return ""; }
};
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 200);
const teamName = (i: number) => t("team.name", { n: i + 1 });

export default function SplitHost({ v, cmd, onNew }: { v: SplitHostView; cmd: (c: object) => void; onNew: () => void }) {
  return v.phase === "lobby" ? <Setup v={v} cmd={cmd} /> : <Reveal v={v} cmd={cmd} onNew={onNew} />;
}

function Setup({ v, cmd }: { v: SplitHostView; cmd: (c: object) => void }) {
  const [who, setWho] = useState<SplitParams["who"]>("all");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [n, setN] = useState(10);
  const [by, setBy] = useState<SplitParams["by"]>("count");
  const [value, setValue] = useState(4);
  const [manual, setManual] = useState(readManual);
  const list = useRef<HTMLUListElement>(null);
  const joinUrl = `${location.origin}/#${v.code}`;
  useRefit(list, () => { if (list.current) fitText(list.current, list.current.clientHeight, 28, 12); }, [v.players.map((p) => p.name).join("|"), who]);
  useEffect(() => {
    try { localStorage.setItem(MANUAL, manual); } catch { /* ignore */ }
  }, [manual]);
  const typed = useMemo(() => lines(manual), [manual]);
  const phones = who === "all" ? v.players.length : who === "some" ? ticked.size : Math.min(n, v.players.length);
  const total = phones + typed.length;
  const go = () =>
    cmd({ t: "split", params: { who, ids: [...ticked], n, by, value, manual: typed, seed: Math.floor(Math.random() * 2147483647) } satisfies SplitParams });
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{t("split.title")}</span></div>
      <div className={hs.lobby}>
        <div className={hs.qr}><Qr text={joinUrl} size={220} /></div>
        <div>
          <p className={hs.join}>{t("lobby.hostJoinAt")} <b>{location.host}</b></p>
          <p className={hs.code} style={{ fontSize: 110 }} data-testid="code">{v.code}</p>
          <p className={hs.count}>{t("lobby.hostPlayerCount", { count: v.players.length })}</p>
        </div>
      </div>
      <div className={s.panel}>
        <fieldset className={s.f}>
          <legend>{t("split.who")}</legend>
          {(["all", "some", "random"] as const).map((w) => (
            <label key={w}><input type="radio" name="who" checked={who === w} onChange={() => setWho(w)} /> {t(`split.who${w[0]!.toUpperCase()}${w.slice(1)}` as "split.whoAll")}</label>
          ))}
          {who === "random" && <label>{t("split.randomN")} <input className={s.num} type="number" min={1} max={200} value={n} onChange={(e) => setN(Math.max(1, Number(e.target.value) || 1))} /></label>}
        </fieldset>
        <fieldset className={s.f}>
          <legend>{t("split.by")}</legend>
          <label><input type="radio" name="by" checked={by === "count"} onChange={() => { setBy("count"); setValue(4); }} /> {t("split.byCount")}</label>
          <label><input type="radio" name="by" checked={by === "size"} onChange={() => { setBy("size"); setValue(4); }} /> {t("split.bySize")}</label>
          <input className={s.num} type="number" min={2} max={by === "count" ? 6 : 60} value={value} onChange={(e) => setValue(Math.max(2, Number(e.target.value) || 2))} aria-label={by === "count" ? t("split.byCount") : t("split.bySize")} />
        </fieldset>
        <label className={s.f}>
          {t("split.manual")}
          <textarea className={s.ta} rows={3} value={manual} onChange={(e) => setManual(e.target.value)} />
        </label>
        <button className={hs.btn} onClick={go} disabled={total < 2}>{t("split.go")} ({total})</button>
      </div>
      <ul ref={list} className={s.people} data-no-clip data-fit>
        {v.players.length === 0 && <li className={hs.empty}>{t("lobby.hostEmpty")}</li>}
        {v.players.map((p) => (
          <li key={p.id} className={hs.player} data-offline={!p.connected}>
            {who === "some" && (
              <input type="checkbox" checked={ticked.has(p.id)} onChange={(e) => setTicked((o) => { const x = new Set(o); if (e.target.checked) x.add(p.id); else x.delete(p.id); return x; })} aria-label={p.name} />
            )}
            <span>{p.name}</span>
            <button className={hs.kick} onClick={() => cmd({ t: "kick", playerId: p.id })} aria-label={`${t("host.kick")} ${p.name}`}>{t("host.kick")}</button>
          </li>
        ))}
      </ul>
    </Stage>
  );
}

function Reveal({ v, cmd, onNew }: { v: SplitHostView; cmd: (c: object) => void; onNew: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const teams = v.teams ?? [];
  useRefit(root, () => root.current?.querySelectorAll<HTMLElement>("[data-list]").forEach((el) => fitText(el, el.clientHeight, 34, 12)), [v.round]);
  // tiles fill in their colour, then names stagger in (transform / opacity / clip-path only)
  useEffect(() => {
    const lv = level(), el = root.current;
    if (!el || lv === "low" || lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead) return;
      const K = kOf(lv);
      const fills = el.querySelectorAll("[data-fill]");
      g.fromTo(fills, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 0.7 * K, ease: "power3.inOut", stagger: 0.12 * K });
      g.from(el.querySelectorAll("[data-n]"), { autoAlpha: 0, y: 18, duration: 0.4 * K, ease: "power3.out", stagger: 0.04 * K, delay: 0.6 * K });
    });
    return () => { dead = true; };
  }, [v.round]);
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{t("split.title")}</span></div>
      <div ref={root} className={s.grid} data-testid="teams" style={{ gridTemplateColumns: `repeat(${teams.length <= 3 ? teams.length : Math.ceil(teams.length / 2)},minmax(0,1fr))` }} data-no-clip>
        {teams.map((x) => (
          <section key={x.index} className={s.tile} style={{ ["--tc" as string]: teamColorVar(x.index) }} data-team={x.index}>
            <div className={s.fill} data-fill />
            <h2 className={s.tname}>{teamName(x.index)}<small>{x.members.length}</small></h2>
            <ul className={s.list} data-list data-fit>
              {x.members.map((m, i) => <li key={`${m}${i}`} data-n>{m}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <div className={hs.ctl}>
        <button className={hs.btn} onClick={() => cmd({ t: "next" })}>{t("split.back")}</button>
        <button className={hs.btn2} onClick={onNew}>{t("host.newGame")}</button>
      </div>
    </Stage>
  );
}
