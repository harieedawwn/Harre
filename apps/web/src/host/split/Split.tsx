/** Group splitter on the projector: pick who, how many teams, deal; teams fill in colour and names stagger in. Lazy-loaded. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { PickGame } from "../roster/Sheet";
import { ROOM_CAP, TEAM_MAX, teamColorVar, type SplitHostView, type SplitParams } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { kOf, level, loadGsap } from "../motion";
import { Invite, JoinCard, Scene } from "../Screens";
import { Ctl, Sec } from "../shell/Shell";
import hs from "../host.module.css";
import s from "./split.module.css";

const Sheet = lazy(() => import("../roster/Sheet"));
const MANUAL = "harre.split.manual";
const readManual = () => {
  try { return localStorage.getItem(MANUAL) ?? ""; } catch { return ""; }
};
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 200);
const within = (x: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(x)) || lo));
/** what the server takes: more is refused as a whole */
const most = (by: SplitParams["by"]) => (by === "count" ? TEAM_MAX : ROOM_CAP);
const teamName = (i: number) => t("team.name", { n: i + 1 });

interface Props { v: SplitHostView; cmd: (c: object) => void; onNew: () => void; quizId: string; onGame: PickGame }
export default function SplitHost({ v, cmd, ...x }: Props) {
  return v.phase === "lobby" ? <Setup v={v} cmd={cmd} /> : <Reveal v={v} cmd={cmd} {...x} />;
}

function Setup({ v, cmd }: { v: SplitHostView; cmd: (c: object) => void }) {
  const [who, setWho] = useState<SplitParams["who"]>("all");
  const [marks, setTicked] = useState<Set<string>>(new Set());
  // whoever left the room meanwhile is no longer ticked
  const ticked = useMemo(() => new Set(v.players.filter((p) => marks.has(p.id)).map((p) => p.id)), [marks, v.players]);
  const [n, setN] = useState(10);
  const [by, setBy] = useState<SplitParams["by"]>("count");
  const [value, setValue] = useState(4);
  const [manual, setManual] = useState(readManual);
  const list = useRef<HTMLUListElement>(null);
  useRefit(list, () => { if (list.current) fitText(list.current, list.current.clientHeight, 28, 12); }, [v.players.map((p) => p.name).join("|"), who]);
  useEffect(() => {
    try { localStorage.setItem(MANUAL, manual); } catch { /* ignore */ }
  }, [manual]);
  const typed = useMemo(() => lines(manual), [manual]);
  const phones = who === "all" ? v.players.length : who === "some" ? ticked.size : Math.min(n, v.players.length);
  const total = phones + typed.length;
  const go = () =>
    cmd({ t: "split", params: { who, ids: [...ticked], n, by, value, manual: typed, seed: Math.floor(Math.random() * 2147483647) } satisfies SplitParams });
  const whoKey = { all: "split.whoAll", some: "split.whoSome", random: "split.whoRandom" } as const;
  return (
    <>
      <Scene />
      <Stage fluid bg={false}>
        <div className={hs.lobby}>
          <JoinCard code={v.code} count={v.players.length} title={t("mode.split.name")} side={
            <div className={s.by}>
              <fieldset><legend>{t("split.by")}</legend>
                {(["count", "size"] as const).map((k) => (
                  <label key={k}><input type="radio" name="by" checked={by === k} onChange={() => { setBy(k); setValue(4); }} /><span>{t(k === "count" ? "split.byCount" : "split.bySize")}</span></label>
                ))}
              </fieldset>
              <input className={s.num} type="number" min={2} max={most(by)} value={value} onChange={(e) => setValue(within(e.target.value, 2, most(by)))} aria-label={by === "count" ? t("split.byCount") : t("split.bySize")} />
            </div>
          } />
          <div className={s.setup}>
            <div className={s.col}>
              <div className={s.who}>
                {(["all", "some", "random"] as const).map((w) => (
                  <label key={w}><input type="radio" name="who" checked={who === w} onChange={() => setWho(w)} /><span>{t(whoKey[w])}</span></label>
                ))}
                {who === "random" && <label className={s.rn}>{t("split.randomN")}<input className={s.num} type="number" min={1} max={200} value={n} onChange={(e) => setN(within(e.target.value, 1, ROOM_CAP))} /></label>}
              </div>
              <ul ref={list} className={s.people} tabIndex={0} data-no-clip data-fit>
                {v.players.length === 0 && <li className={s.none}>{t("lobby.hostEmpty")}</li>}
                {v.players.map((p) => {
                  const body = <><Avatar id={p.id} bust className={s.fig} /><span>{p.name}</span></>;
                  return (
                    <li key={p.id} className={s.chip} data-offline={!p.connected || undefined} data-on={who !== "some" || ticked.has(p.id) || undefined}>
                      {who === "some" ? <label><input type="checkbox" checked={ticked.has(p.id)} onChange={(e) => setTicked((o) => { const x = new Set(o); if (e.target.checked) x.add(p.id); else x.delete(p.id); return x; })} />{body}</label> : body}
                    </li>
                  );
                })}
              </ul>
            </div>
            <label className={s.manual}><span>{t("split.manual")}</span><textarea className={s.ta} value={manual} onChange={(e) => setManual(e.target.value)} /></label>
          </div>
        </div>
      </Stage>
      <Ctl primary={{ label: `${t("split.go")} (${total})`, onClick: go, disabled: total < 2 }}><Invite code={v.code} /></Ctl>
    </>
  );
}

function Reveal({ v, cmd, quizId, onGame }: Props) {
  const [pick, setPick] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const teams = v.teams ?? [];
  useRefit(root, () => {
    const els = [...(root.current?.querySelectorAll<HTMLElement>("[data-list]") ?? [])];
    const k = Number(document.documentElement.style.getPropertyValue("--scale")) || 1;
    const m = Math.min(...els.map((el) => fitText(el, el.clientHeight, 34 * k, 12)));
    els.forEach((el) => (el.style.fontSize = `${m}px`));
  }, [v.round]);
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
    <>
    <Stage fluid>
      <h1 className={s.h}>{t("split.title")}</h1>
      <div ref={root} className={s.grid} data-testid="teams" style={{ gridTemplateColumns: `repeat(${teams.length <= 3 ? teams.length : Math.ceil(teams.length / 2)},minmax(0,1fr))` }} data-no-clip>
        {teams.map((x) => (
          <section key={x.index} className={s.tile} style={{ ["--tc" as string]: teamColorVar(x.index) }} data-team={x.index}>
            <div className={s.fill} data-fill />
            <h2 className={s.tname}>{teamName(x.index)}<small>{x.members.length}</small></h2>
            <ul className={s.list} data-list data-fit data-one={Math.max(...teams.map((x) => x.members.length)) <= 8 || undefined}>
              {x.members.map((m, i) => <li key={`${m}${i}`} data-n>{m}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </Stage>
    <Ctl primary={{ label: t("split.back"), onClick: () => cmd({ t: "next" }) }}><Sec onClick={() => setPick(true)}>{t("roster.go")}</Sec></Ctl>
    {pick && <Suspense fallback={null}><Sheet quizId={quizId} onGame={onGame} close={() => setPick(false)} people={people(v)} teams={Object.fromEntries(teams.flatMap((x) => x.ids.map((id) => [id, x.index])))} /></Suspense>}
    </>
  );
}

/** everybody in the split; whoever has no phone is known by name only */
const people = (v: SplitHostView) => (v.teams ?? []).flatMap((x) => x.ids.map((id, i) => v.players.find((p) => p.id === id) ?? { id, name: x.members[i]!, typed: true }));
