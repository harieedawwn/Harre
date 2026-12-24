/**
 * One question in full on the phone: prompt, picture, formula, choices, then right or wrong in the same place and "Câu tiếp".
 * The question part scrolls when it is long; the answers and the button stay under the thumb. Knows nothing about the game
 * around it: the parent gives a question, sends the value and brings the result.
 */
import { useRef, useState } from "react";
import type { TugAsk, TugResult } from "@harre/core";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import ps from "../play.module.css";
import { picture, T } from "./text";
import s from "./ask.module.css";

/** a tap this soon after the question came is the second half of a double tap (the server ignores it as well) */
export const TOO_FAST_MS = 350;
/** … and a tap on the button that takes the place of the one just pressed */
const SAME_TAP_MS = 300;

export interface AskProps {
  ask: TugAsk;
  pack: string | null;
  /** no answer now (the clock stands still) */
  off?: boolean;
  /** an answer is on its way */
  sent: boolean;
  result: TugResult | null;
  /** elapsed = ms since the question was shown */
  onSend: (value: string | string[], elapsed: number) => void;
  onNext: () => void;
}

/** how much text there is decides the size of the letters */
const sizeOf = (a: TugAsk) => {
  const longest = Math.max(0, ...a.choices.map((c) => c.text.length)), sum = a.choices.reduce((n, c) => n + c.text.length, 0);
  return longest > 70 || sum > 260 ? "s" : longest > 32 || sum > 130 ? "m" : "l";
};

export function Ask({ ask, pack, off, sent, result, onSend, onNext }: AskProps) {
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [pt, setPt] = useState<[number, number] | null>(null);
  const shown = useRef(performance.now());
  const tapped = useRef(0);
  const done = !!result, shut = !!off || sent || done;
  const send = (value: string | string[]) => {
    const elapsed = Math.round(performance.now() - shown.current);
    if (shut || elapsed < TOO_FAST_MS) return false;
    tapped.current = performance.now();
    onSend(value, elapsed);
    return true;
  };
  const pick = (id: string) => {
    if (ask.type === "choice") return void (send(id) && setPicked([id]));
    if (shut) return;
    setPicked((p) => (!p.includes(id) ? [...p, id] : ask.type === "multi" || p[p.length - 1] === id ? p.filter((x) => x !== id) : p));
  };
  const value = ask.type === "text" ? text.trim() : ask.type === "pinpoint" ? pt && `${pt[0].toFixed(4)},${pt[1].toFixed(4)}` : picked.length && (ask.type !== "order" || picked.length === ask.choices.length) ? picked : null;
  const key = result && !result.ok ? (result.key ?? {}) : null;
  /** the letters that were right, once that is known */
  const right = result && (result.ok ? picked : (key!.ids ?? []));
  const src = picture(pack, ask.media);
  const pictures = ask.choices.some((c) => c.image);
  const order = ask.type === "order";
  const label = { choice: "", multi: t("q.multiSubmit"), order: t("q.orderSubmit"), text: t("q.typeSubmit"), pinpoint: t("q.pinSubmit") }[ask.type];
  const hint = ask.type === "multi" ? t("q.multiHint") : order ? t("q.orderHint") : ask.type === "pinpoint" ? t("q.pinHint") : "";
  const say = result ? (result.ok ? t("ask.right") : t("ask.wrong")) : hint;

  return (
    <div className={s.ask} data-type={ask.type} data-testid="ask" data-n={ask.n} data-done={done || undefined}>
      <div className={s.q} tabIndex={0} role="group" aria-label={t("ask.question")}>
        <p className={s.prompt} data-size={ask.prompt.length > 140 ? "s" : ask.prompt.length > 60 || ask.media ? "m" : "l"}><T text={ask.prompt} /></p>
        {ask.media && (src ? (
          <span className={s.pic}><span className={s.frame}>
            <img src={src} alt="" decoding="async" draggable={false} data-testid="ask-img"
              onPointerDown={ask.type === "pinpoint" ? (e) => {
                if (shut) return;
                const r = e.currentTarget.getBoundingClientRect(), c = (v: number) => Math.min(1, Math.max(0, v));
                setPt([c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]);
              } : undefined} />
            {key?.regions?.map((r, i) => <i key={i} className={s.region} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />)}
            {pt && <i className={s.mark} data-testid="pin-mark" style={{ left: `${pt[0] * 100}%`, top: `${pt[1] * 100}%` }} />}
          </span></span>
        ) : <p className={s.lost}>{t("q.pinNoImage")}</p>)}
      </div>
      <div className={s.answers} tabIndex={done ? 0 : undefined}>
        {ask.type === "text" && (
          <form id="ask" className={s.field} onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }}>
            <input className={ps.input} autoComplete="off" autoCapitalize="off" enterKeyHint="send" maxLength={80} aria-label={t("q.typePlaceholder")} placeholder={t("q.typePlaceholder")} value={text} readOnly={shut} onChange={(e) => setText(e.target.value)}
              ref={(el) => { if (el && !el.dataset.met) { el.dataset.met = "1"; if (matchMedia("(pointer:fine)").matches) el.focus({ preventScroll: true }); } if (el && done) el.blur(); }} />
            {key?.accept && <p className={s.accept}>{t("ask.answer")} <b><T text={key.accept.join(" / ")} /></b></p>}
          </form>
        )}
        {ask.choices.length > 0 && (
          <div className={s.list} data-n={ask.choices.length} data-size={sizeOf(ask)} data-short={ask.choices.length > 3 && ask.choices.every((c) => c.text.length <= 14 && !c.text.includes("$")) || undefined} data-pictures={pictures || undefined}>
            {ask.choices.map((c, i) => {
              const at = picked.indexOf(c.id), place = right?.indexOf(c.id) ?? -1, mine = at >= 0;
              const state = !done ? (sent && !mine ? "out" : undefined) : order ? "right" : place >= 0 ? "right" : mine ? "wrong" : "out";
              return (
                <button key={c.id} type="button" data-pad data-i={i} className={s.choice} disabled={shut} aria-label={`${"ABCDEF"[i]} ${c.text}${state === "right" && !order ? `, ${t("q.revealCorrect")}` : ""}`.trim()} data-state={state} aria-pressed={ask.type === "choice" && !mine ? undefined : mine}
                  style={order && done ? { order: place } : undefined} onClick={() => pick(c.id)}>
                  <b className={s.letter}>
                    {state === "wrong" ? <Icon n="close" size={24} /> : done && !order && state === "right" ? <Icon n="check" size={26} /> : order && (done || mine) ? (done ? place : at) + 1 : "ABCDEF"[i]}
                  </b>
                  <span className={s.words}>
                    {c.image && <img src={picture(pack, c.image) ?? undefined} alt="" decoding="async" draggable={false} />}
                    {c.text && <T text={c.text} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className={s.foot} data-ok={result ? result.ok : undefined}>
        {(say || ask.type === "choice") && <p className={s.say} role="status" data-testid="ask-result">{say}</p>}
        {done ? (
          <button key="next" type="button" className={ps.btn} data-confirm data-next onClick={() => { if (performance.now() - tapped.current > SAME_TAP_MS) onNext(); }}>{t("ask.next")}</button>
        ) : label ? (
          <button key="send" type={ask.type === "text" ? "submit" : "button"} form={ask.type === "text" ? "ask" : undefined} className={ps.btn} data-confirm disabled={shut || !value} onClick={ask.type === "text" ? undefined : () => value && send(value)}>{label}</button>
        ) : <span className={s.gap} />}
      </div>
    </div>
  );
}
