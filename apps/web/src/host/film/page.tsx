/** /cine.html: every scene of the projector alone, to look at closely: who, how many, which nature, which hue, 16:9 or 4:3, slowly, and the film at any second. Not linked from anywhere. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { THEME_COLORS, type ThemeColor } from "@harre/core";
import { sfx } from "../../sound";
// words of a page nobody is linked to: vi.json travels to every phone
import words from "../../text/cine.json";
import type { Nature } from "../../three/cine/figure";
import type { Print } from "../live/cine";
import { TugStage } from "../tug/Tug";
import { Codes } from "../../ui/Avatar";
import { Cine } from "./Cine";
import { RaceStage } from "../race/Race";
import { Rare } from "../rare/Rare";
import { PEOPLE, pupils, raceFor, rareFor, storyFor, tugFor, viewFor } from "./cast";
import { Hunt } from "./hunt";
import { Table } from "./Table";
import type { StoryId } from "./story";
import s from "./page.module.css";

type Word = keyof typeof words;
const t = (k: Word) => words[k];

const q = new URLSearchParams(location.search);
// ?slow=on / off: what a weak machine gets
if (q.has("slow")) document.documentElement.dataset.slow = q.get("slow")!;
const NATURES: readonly Nature[] = ["confident", "shy", "silly", "cool", "sweet"];
const FILMS = ["film.classic", "film.duo", "film.close", "film.even", "film.comeback", "film.runaway", "film.team", "film.none"] as const;
const RARE = ["rare.solo", "rare.streak", "rare.jump", "rare.lastUp", "rare.close", "rare.noneRight", "rare.allRight"] as const;
const SCENES = [...FILMS, "prints", "tug.in", "tug.won", "tug.draw", "race.start", "race.end", "hunt.dark", "hunt.catch", ...RARE] as const;
type SceneId = (typeof SCENES)[number];
const isFilm = (x: SceneId): x is (typeof FILMS)[number] => x.startsWith("film.");
const none = () => {};
const turned = <T,>(l: T[], on: boolean) => (on && l.length > 1 ? [l[1]!, l[0]!, ...l.slice(2)] : l);
const start = Date.now();
const now = () => start;

/** scenes of two: the one on the left has the first nature, and either may win */
const TWO: readonly SceneId[] = ["film.duo", "film.close", "film.even"];
type Side = "left" | "right";

interface ShowProps { scene: SceneId; n: number; first: number; as: Nature; as2: Nature; win: Side; hand: { rate: number; to: number | null }; onTime: (x: number, secs: number) => void }
function Show({ scene, n, first, as, as2, win, hand, onTime }: ShowProps) {
  const two = TWO.includes(scene), swap = two && win === "right";
  const all = useMemo(() => turned(pupils(n, first).map((p, i) => (q.has("code") && !i ? { ...p, code: q.get("code")! } : p)), swap), [n, first, swap]), codes = useMemo(() => new Map(all.map((p) => [p.id, p.code])), [all]);
  const story = useMemo(() => {
    const x = storyFor(isFilm(scene) ? (scene.slice(5) as StoryId | "even" | "duo") : "classic", all);
    return two ? { ...x, want: { ...x.want, left: swap ? (1 as const) : (0 as const) } } : x;
  }, [scene, all, two, swap]);
  const [prints, setPrints] = useState<Print[] | null>(null), [over, setOver] = useState(false);
  // the tug's end begins from a match that runs
  const [won, setWon] = useState(false);
  useEffect(() => {
    if (scene !== "tug.won" && scene !== "tug.draw") return;
    const id = setInterval(() => { if (document.querySelector("[data-live=tug][data-on]")) setWon(true); }, 300);
    return () => clearInterval(id);
  }, [scene]);
  const tug = useMemo(() => tugFor(all, scene === "tug.in" ? {} : won ? { phase: "podium", winner: scene === "tug.won" ? 0 : "draw", pos: scene === "tug.won" ? -100 : 0 } : { phase: "open", right: [6, 5] }), [all, scene, won]);
  const end = useMemo(() => ({ onEnd: (p: Print[]) => { setPrints(p); setOver(true); } }), []);
  const done = useCallback((e: boolean) => { if (e && !q.has("hold")) setOver(true); }, []);
  const race = useMemo(() => raceFor(all, scene === "race.end"), [all, scene]);
  const rope = useMemo(() => ({ ...storyFor("classic", all), id: "team" as const, draw: scene === "tug.draw", acts: tug.teams.map((x, i) => ({ place: scene === "tug.draw" ? 1 : i + 1, name: i ? "Đội phải" : "Đội trái", score: "", people: x.members.slice(0, 6).map((m) => ({ id: m.id, name: m.name, code: m.avatar })) })) }), [tug, all, scene]);
  if (scene.startsWith("hunt.")) return <Hunt all={all} teacher={scene === "hunt.dark"} />;
  if (scene.startsWith("rare.")) return over ? null : <Rare v={viewFor(all)} m={rareFor(scene.slice(5), all)} onDone={() => { if (!q.has("hold")) setOver(true); }} />;
  return (
    <Codes.Provider value={codes}>
      {over || scene === "prints" ? <Table v={viewFor(all)} story={scene.startsWith("tug") ? rope : story} prints={prints} frozen={over} onStill={none} onAwards={none} onAgain={none} onHome={none} onMode={none} onQuiz={none} busy={false} />
        : isFilm(scene) ? <Cine story={story} all={all} as={swap ? as2 : as} as2={two ? (swap ? as : as2) : undefined} hand={hand} onTime={onTime} onPrints={setPrints} onDone={done} />
        : scene.startsWith("race") ? <RaceStage v={race} now={Date.now} />
        : <TugStage v={tug} now={now} end={end} />}
    </Codes.Provider>
  );
}

export function CinePage() {
  const [scene, setScene] = useState<SceneId>(SCENES.find((x) => x === q.get("scene")) ?? "film.classic");
  const [n, setN] = useState(Number(q.get("n") ?? 12));
  const [i, setI] = useState(Number(q.get("p") ?? 0) % PEOPLE.length);
  const [as, setAs] = useState<Nature>((q.get("as") as Nature) || "confident");
  const [as2, setAs2] = useState<Nature>((q.get("as2") as Nature) || "shy");
  const [win, setWin] = useState<Side>(q.get("win") === "right" ? "right" : "left");
  const [color, setColor] = useState<ThemeColor>((q.get("color") as ThemeColor) || "plum");
  const [four, setFour] = useState(q.get("size") === "4:3");
  const [rate, setRate] = useState(1);
  const [run, setRun] = useState(0);
  const [begun, setBegun] = useState(q.has("gl"));
  const hand = useMemo(() => ({ rate: 1, to: null as number | null }), []);
  const line = useRef<HTMLInputElement>(null), num = useRef<HTMLOutputElement>(null);
  useLayoutEffect(() => { Object.assign(document.documentElement.dataset, { color, ground: "silk" }); }, [color]);
  const [held, setHeld] = useState(false);
  hand.rate = 1;
  useEffect(() => { void import("../../three/stage").then((m) => { m.Stage3D.rate = held ? 0 : rate; }); }, [held, rate]);
  const at = useCallback((x: number, secs: number) => {
    line.current!.max = String(secs);
    line.current!.value = String(x);
    num.current!.value = x.toFixed(2).replace(".", ",");
  }, []);
  const again = () => { setRun((k) => k + 1); setHeld(false); };
  useEffect(() => { void sfx.load("end"); for (const g of ["tug", "race", "board", "picker"] as const) void sfx.load(g); }, []);
  const pick = <T extends string>(label: Word, list: readonly T[], v: T, set: (x: T) => void, name: (x: T) => string) => (
    <label className={s.pick}><span>{t(label)}</span><select value={v} onChange={(e) => { set(e.target.value as T); setRun((k) => k + 1); }}>{list.map((x) => <option key={x} value={x}>{name(x)}</option>)}</select></label>
  );
  return (
    <main className={s.page}>
      <div className={s.room}>
        <div className={s.screen} data-four={four || undefined}>
          {begun ? <Show key={`${run}:${scene}:${n}:${i}:${as}:${as2}:${win}:${color}:${four}`} scene={scene} n={n} first={i} as={as} as2={as2} win={win} hand={hand} onTime={at} />
            : <button className={s.start} data-primary onClick={() => { sfx.wake(); setBegun(true); }}>{t("start")}</button>}
        </div>
      </div>
      <div className={s.time}>
        <button onClick={() => setHeld(!held)}>{t(held ? "play" : "pause")}</button>
        <button onClick={again}>{t("again")}</button>
        <input ref={line} type="range" min={0} max={30} step={0.01} defaultValue={0} disabled={!isFilm(scene)} aria-label={t("time")} onInput={(e) => { hand.to = Number(e.currentTarget.value); setHeld(true); }} />
        <output ref={num}>0,00</output>
      </div>
      <div className={s.picks}>
        {pick("scene", SCENES, scene, setScene, (x) => t(x))}
        {pick("people", ["1", "2", "3", "12", "20", "45"], String(n), (x) => setN(Number(x)), (x) => x)}
        {pick("person", PEOPLE.map((p) => p.id), PEOPLE[i]!.id, (id) => setI(PEOPLE.findIndex((p) => p.id === id)), (id) => PEOPLE.find((p) => p.id === id)!.name)}
        {pick("nature", NATURES, as, setAs, (x) => t(`as.${x}`))}
        <div className={s.pick} role="group" aria-label={t("hue")}><span>{t("hue")}</span>{THEME_COLORS.map((x, k) => <button key={x} className={s.hue} data-color={x} aria-label={`${t("hue")} ${k + 1}`} aria-pressed={x === color} onClick={() => { setColor(x); setRun((r) => r + 1); }} />)}</div>
        {pick("size", ["16:9", "4:3"] as const, four ? "4:3" : "16:9", (x) => setFour(x === "4:3"), (x) => x)}
        <label className={s.pick}><span>{t("speed")}</span><select value={rate} onChange={(e) => setRate(Number(e.target.value))}>{[1, 0.5, 0.25, 0.1].map((x) => <option key={x} value={x}>{String(x).replace(".", ",")}×</option>)}</select></label>
        {TWO.includes(scene) && pick("nature2", NATURES, as2, setAs2, (x) => t(`as.${x}`))}
        {TWO.includes(scene) && pick("win", ["left", "right"] as const, win, setWin, (x) => t(`win.${x}`))}
      </div>
    </main>
  );
}
