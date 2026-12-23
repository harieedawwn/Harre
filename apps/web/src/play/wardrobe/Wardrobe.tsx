/** The phone lobby: your avatar large and alive, one tab per slot, one button for a surprise. Pictures only, no 3D engine. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AVATAR_SLOTS, cleanAvatar, randomAvatar } from "@harre/core/avatar";
import { soundPrefs } from "../../sound/prefs";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { HAIR_CSS, SKIN_CSS } from "../../ui/look";
import { keepAvatar } from "./mine";
import s from "./wardrobe.module.css";

const TABS = ["outfit", "hair", "hat", "face", "back", "body"] as const;
type Tab = (typeof TABS)[number];
const at = (id: string) => AVATAR_SLOTS.findIndex((x) => x.id === id);
const count = (id: string) => AVATAR_SLOTS[at(id)]!.n;
const put = (code: string, id: string, v: number) => cleanAvatar([...code].map((c, i) => (i === at(id) ? v.toString(36) : c)).join(""));

export default function Wardrobe({ avatar, send, children }: { avatar: string; send: (m: object) => void; children?: ReactNode }) {
  const [code, setCode] = useState(avatar);
  const [tab, setTab] = useState<Tab>("outfit");
  const list = useRef<HTMLDivElement>(null);
  const fig = useRef<HTMLDivElement>(null);
  const wait = useRef(0);
  const told = useRef(avatar);
  useEffect(() => () => clearTimeout(wait.current), []);
  const wear = (next: string) => {
    if (next === code) return;
    setCode(next);
    keepAvatar(next);
    // trying on ten hats in a row is one or two messages, the last one always arrives
    clearTimeout(wait.current);
    wait.current = window.setTimeout(() => { if (told.current !== next) send({ t: "setAvatar", avatar: (told.current = next) }); }, 280);
    if (soundPrefs().on) void import("../../sound/engine").then(({ sfx }) => sfx.play("ph.wear"));
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) fig.current?.animate?.([{ transform: "none" }, { transform: "scale(1.035,.955)" }, { transform: "scale(.99,1.015)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.23,1,.32,1)" });
  };
  const val = (id: string) => parseInt(code[at(id)]!, 36);
  // the chosen one is in sight when a tab opens
  useEffect(() => {
    const el = list.current, on = el?.querySelector<HTMLElement>("[data-tile][aria-pressed=true]");
    if (el) { el.scrollLeft = on ? on.offsetLeft - el.clientWidth / 2 + 38 : 0; el.scrollTop = on ? on.offsetTop - el.clientHeight / 2 + 38 : 0; }
  }, [tab]);
  const dots = (id: "skin" | "hairColor", css: string[]) => (
    <div className={s.dots} role="group" aria-label={t(`avatar.${id}`)}>
      {css.map((c, i) => <button key={c} type="button" className={s.dot} style={{ "--dot": c } as CSSProperties} aria-pressed={val(id) === i} aria-label={`${t(`avatar.${id}`)} ${i + 1}`} onClick={() => wear(put(code, id, i))} />)}
    </div>
  );
  return (
    <div className={s.root} data-testid="wardrobe">
      <div className={s.stage}>
        <div className={s.head}>{children}</div>
        <div ref={fig} className={s.fig}><Avatar code={code} className={s.me} /></div>
        <button type="button" className={s.random} onClick={() => wear(randomAvatar(Math.random))}>{t("avatar.random")}</button>
      </div>
      <div className={s.panel}>
        <div className={s.tabs} role="tablist" aria-label={t("avatar.title")}>
          {TABS.map((x) => <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={(e) => { setTab(x); e.currentTarget.scrollIntoView({ block: "nearest", inline: "center" }); }}>{t(`avatar.${x}`)}</button>)}
        </div>
        {tab === "hair" && dots("hairColor", HAIR_CSS)}
        {tab === "body" && dots("skin", SKIN_CSS)}
        <div ref={list} className={s.list} role="tabpanel" data-tab={tab} style={{ "--sheet": `url(/3d/sprite/tab-${tab}.webp)`, "--rows": Math.ceil(count(tab) / 6) } as CSSProperties}>
          {Array.from({ length: count(tab) }, (_, i) => {
            const none = i === 0 && (tab === "hat" || tab === "face" || tab === "back");
            return (
              <button key={i} type="button" data-tile className={s.tile} aria-pressed={val(tab) === i} aria-label={none ? t("avatar.none") : `${t(`avatar.${tab}`)} ${i + 1}`} onClick={() => wear(put(code, tab, i))}>
                {none ? t("avatar.none") : <i style={{ "--x": i % 6, "--y": Math.floor(i / 6) } as CSSProperties} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
