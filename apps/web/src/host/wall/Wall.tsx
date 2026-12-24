/** Anonymous wall on the projector: masonry cards or a word cloud, switchable live. Text only, never HTML. */
import { useEffect, useMemo, useRef, useState } from "react";
import { wordCounts, type HostView, type WallHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { Invite, Lobby } from "../Screens";
import { nb } from "../Words";
import { fitText, useRefit } from "../fit";
import { Switch } from "../shell/Menu";
import { Ctl, Sec } from "../shell/Shell";
import { ToolSheet } from "../shell/ToolSheet";
import ts from "../shell/tool.module.css";
import { layoutCloud } from "./cloud";
import s from "./wall.module.css";

interface Props { v: WallHostView; cmd: (c: object) => void; onNew: () => void }

function Form({ onOpen, onCancel }: { onOpen: (c: object) => void; onCancel: () => void }) {
  const [prompt, setPrompt] = useState("");
  const [display, setDisplay] = useState<"cards" | "cloud">("cards");
  const [perPlayer, setPer] = useState(3);
  const [approve, setApprove] = useState(false);
  return (
    <form id="tool-form" className={ts.form} onSubmit={(e) => { e.preventDefault(); onOpen({ t: "wallOpen", prompt: prompt.trim(), display, perPlayer, approve }); }}>
      <label>{t("wall.prompt")}<input value={prompt} maxLength={200} onChange={(e) => setPrompt(e.target.value)} autoFocus /></label>
      <div className={ts.pick} role="radiogroup" aria-label={t("wall.title")}>
        {(["cards", "cloud"] as const).map((d) => <label key={d}><input type="radio" name="display" checked={display === d} onChange={() => setDisplay(d)} /><span>{t(`wall.${d}`)}</span></label>)}
      </div>
      <label className={ts.inline}><span>{t("wall.perPlayer")}</span>
        <select value={perPlayer} onChange={(e) => setPer(Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      </label>
      <Switch label={t("wall.approve")} on={approve} onChange={setApprove} />
      <Ctl primary={{ label: t("wall.open"), form: "tool-form" }}><Sec onClick={onCancel}>{t("poll.cancel")}</Sec></Ctl>
    </form>
  );
}

export default function WallHost({ v, cmd, onNew }: Props) {
  const [review, setReview] = useState(false);
  const [editing, setEditing] = useState(false);
  const shown = v.posts.filter((p) => p.approved && !p.hidden);
  const pending = v.posts.filter((p) => !p.approved && !p.hidden);
  const [font, setFont] = useState(false);
  useEffect(() => { void document.fonts.load("800 60px 'Archivo Wide'", "Đại nội").then(() => setFont(true)); }, []); // widths are measured on a canvas
  const cloud = useMemo(() => (v.display === "cloud" ? layoutCloud(wordCounts(shown.map((p) => p.text)), innerWidth < innerHeight ? 712 : 1472, innerWidth < innerHeight ? 900 : 600) : []), [v.display, font, shown.map((p) => p.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const other = v.display === "cards" ? "cloud" : "cards";
  const flip = <Sec onClick={() => cmd({ t: "wallDisplay", display: other })}>{t(`wall.${other}`)}</Sec>;
  const check = pending.length > 0 && <Sec onClick={() => setReview(!review)}>{t("wall.review", { n: pending.length })}</Sec>;
  const cards = useRef<HTMLDivElement>(null);
  // every post stays readable: the type shrinks until the columns fit, and past 15px the row scrolls sideways
  useRefit(cards, () => {
    const el = cards.current!, k = Number(document.documentElement.style.getPropertyValue("--scale")) || 1;
    fitText(el, el.clientHeight, Math.round((shown.length > 24 ? 22 : shown.length > 9 ? 28 : 34) * Math.min(k, 1.25)), 15);
  }, [v.display, v.phase, editing, shown.map((p) => p.id).join(",")]);
  if (editing) return <ToolSheet title={t("wall.new")}><Form onCancel={() => setEditing(false)} onOpen={(c) => { cmd(c); setEditing(false); }} /></ToolSheet>;
  return (
    <>
      {v.phase === "lobby" ? (
        <Lobby v={{ ...v, players: v.players as HostView["players"] }} title={t("wall.title")} cmd={cmd} />
      ) : (
        <Stage fluid>
          <div className={s.wrap} data-testid="wall-stage" data-display={v.display}>
            <div className={s.head}><p className={s.q} data-long={v.prompt.length > 90 || undefined}>{nb(v.prompt)}</p><span className={s.cnt}>{t("wall.count", { n: shown.length })}{pending.length > 0 && <small>{t("wall.pendingCount", { n: pending.length })}</small>}</span></div>
            {v.display === "cards" ? (
              <div ref={cards} className={s.cards} tabIndex={0} data-fit data-dense={shown.length > 24 ? 2 : shown.length > 9 ? 1 : undefined}>
                {shown.length === 0 && <p className={s.empty}>{t("wall.empty")}</p>}
                {shown.map((p, i) => (
                  <div key={p.id} className={s.card} data-testid="wall-card" style={{ ["--cc" as string]: `var(--c${(i % 4) + 1})` }}>
                    <span>{p.text}</span>
                    <button className={s.x} onClick={() => cmd({ t: "wallHide", postId: p.id, hidden: true })} aria-label={t("wall.hide")}>{t("wall.hide")}</button>
                  </div>
                ))}
              </div>
            ) : (
              <div className={s.cloud} data-testid="wall-cloud">
                {cloud.map((w, i) => (
                  <span key={w.word} className={s.word} data-testid="cloud-word" style={{ left: w.x, top: w.y, fontSize: w.size, ["--cc" as string]: `var(--c${(i % 4) + 1})` }}>{w.word}<sup>{w.count > 1 ? w.count : ""}</sup></span>
                ))}
              </div>
            )}
          </div>
        </Stage>
      )}
      {/* unapproved posts are never on the stage by themselves: the teacher opens the list on purpose */}
      {review && pending.length > 0 && (
        <section className={s.pending} data-testid="wall-pending" data-panel aria-label={t("wall.pending")}>
          <h2>{t("wall.pending")}</h2><p>{t("wall.reviewNote")}</p>
          <ul>{pending.map((p) => (
            <li key={p.id}><span>{p.text}</span>
              <button type="button" onClick={() => cmd({ t: "wallApprove", postId: p.id })}>{t("wall.approveBtn")}</button>
              <button type="button" onClick={() => cmd({ t: "wallHide", postId: p.id, hidden: true })}>{t("wall.hide")}</button>
            </li>
          ))}</ul>
        </section>
      )}
      {v.phase === "lobby" && <Ctl primary={{ label: t("wall.new"), onClick: () => setEditing(true) }}><Invite code={v.code} /></Ctl>}
      {v.phase === "open" && <Ctl primary={{ label: t("wall.close"), onClick: () => cmd({ t: "wallClose" }) }}>{check}{flip}</Ctl>}
      {v.phase === "closed" && <Ctl primary={{ label: t("wall.new"), onClick: () => setEditing(true) }}>{check}{flip}<Sec onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("end.close")}</Sec></Ctl>}
      {v.phase === "ended" && <Ctl primary={{ label: t("host.newGame"), onClick: onNew }} />}
    </>
  );
}
