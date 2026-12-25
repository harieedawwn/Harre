/** /cine.html: one cutscene alone, to look at closely: who, which nature, which hue, 16:9 or 4:3, slowly, at any second. Not linked from anywhere. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { THEME_COLORS, type ThemeColor } from "@harre/core";
import { sfx } from "../../sound";
// words of a page nobody is linked to: vi.json travels to every phone
import words from "../../text/cine.json";
import type { Nature } from "../../three/cine/player";
import { Cine } from "./Cine";
import s from "./page.module.css";

type Word = keyof typeof words;
const t = (k: Word) => words[k];

const q = new URLSearchParams(location.search);
// ?slow=on / off: what a weak machine gets
if (q.has("slow")) document.documentElement.dataset.slow = q.get("slow")!;
/** everyday, áo dài, tall hats, wide hats, long hair, a costume; short and long names */
const PEOPLE = [
  { id: "a", code: "01000000", name: "Nguyễn Gia Huy" },
  { id: "b", code: "11b06000", name: "Trần Khánh Linh" },
  { id: "c", code: "02310f00", name: "Lê Đức Duy" },
  { id: "d", code: "10d19100", name: "Phạm Thị Phương Uyên" },
  { id: "e", code: "0320cd30", name: "Võ An" },
  { id: "f", code: "13h2ia00", name: "Huỳnh Nguyễn Hoàng Phương Quyên" },
  { id: "g", code: "0041pe00", name: "Đặng Bảo Khánh" },
  { id: "h", code: "1160x000", name: "Bùi Thuỳ Dương" },
  { id: "i", code: "0080qi01", name: "Christopher" },
];
const SECS = 12.6;
const NATURES: readonly Nature[] = ["confident", "shy", "silly", "cool", "sweet"];

export function CinePage() {
  const [i, setI] = useState(Number(q.get("p") ?? 0) % PEOPLE.length);
  const [as, setAs] = useState<Nature>((q.get("as") as Nature) || "confident");
  const [color, setColor] = useState<ThemeColor>((q.get("color") as ThemeColor) || "plum");
  const [four, setFour] = useState(q.get("size") === "4:3");
  const [rate, setRate] = useState(1);
  const [run, setRun] = useState(0);
  const [begun, setBegun] = useState(q.has("gl"));
  const hand = useMemo(() => ({ rate: 1, to: null as number | null }), []);
  const line = useRef<HTMLInputElement>(null), num = useRef<HTMLOutputElement>(null);
  useLayoutEffect(() => { Object.assign(document.documentElement.dataset, { color, ground: "silk" }); }, [color]);
  const [held, setHeld] = useState(false);
  hand.rate = held ? 0 : rate;
  const who = useMemo(() => ({ ...PEOPLE[i]!, ...(q.has("code") ? { code: q.get("code")! } : {}) }), [i]);
  const at = (x: number) => {
    line.current!.value = String(x);
    num.current!.value = x.toFixed(2).replace(".", ",");
  };
  const again = () => { hand.to = 0; setHeld(false); };
  useEffect(() => { void sfx.load("end"); }, []);
  const pick = <T extends string>(label: Word, list: readonly T[], v: T, set: (x: T) => void, name: (x: T) => string) => (
    <label className={s.pick}><span>{t(label)}</span><select value={v} onChange={(e) => { set(e.target.value as T); setRun((n) => n + 1); }}>{list.map((x) => <option key={x} value={x}>{name(x)}</option>)}</select></label>
  );
  return (
    <main className={s.page}>
      <div className={s.room}>
        <div className={s.screen} data-four={four || undefined}>
          {begun ? <Cine key={`${run}:${i}:${as}:${color}:${four}`} who={who} all={PEOPLE} as={as} hand={hand} onTime={at} onDone={() => {}} />
            : <button className={s.start} data-primary onClick={() => { sfx.wake(); setBegun(true); }}>{t("start")}</button>}
        </div>
      </div>
      <div className={s.time}>
        <button onClick={() => setHeld(!held)}>{t(held ? "play" : "pause")}</button>
        <button onClick={again}>{t("again")}</button>
        <input ref={line} type="range" min={0} max={SECS} step={0.01} defaultValue={0} aria-label={t("time")} onInput={(e) => { hand.to = Number(e.currentTarget.value); setHeld(true); }} />
        <output ref={num}>0,00</output>
      </div>
      <div className={s.picks}>
        {pick("person", PEOPLE.map((p) => p.id), who.id, (id) => setI(PEOPLE.findIndex((p) => p.id === id)), (id) => PEOPLE.find((p) => p.id === id)!.name)}
        {pick("nature", NATURES, as, setAs, (x) => t(`as.${x}`))}
        <div className={s.pick} role="group" aria-label={t("hue")}><span>{t("hue")}</span>{THEME_COLORS.map((x, n) => <button key={x} className={s.hue} data-color={x} aria-label={`${t("hue")} ${n + 1}`} aria-pressed={x === color} onClick={() => { setColor(x); setRun((k) => k + 1); }} />)}</div>
        {pick("size", ["16:9", "4:3"] as const, four ? "4:3" : "16:9", (x) => setFour(x === "4:3"), (x) => x)}
        <label className={s.pick}><span>{t("speed")}</span><select value={rate} onChange={(e) => setRate(Number(e.target.value))}>{[1, 0.5, 0.25, 0.1].map((x) => <option key={x} value={x}>{String(x).replace(".", ",")}×</option>)}</select></label>
      </div>
    </main>
  );
}
