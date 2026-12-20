/** Anonymous wall on the projector: masonry cards or a word cloud, switchable live. Text only, never HTML. */
import { useMemo, useState } from "react";
import { wordCounts, type HostView, type WallHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { Lobby } from "../Screens";
import hs from "../host.module.css";
import { layoutCloud } from "./cloud";
import s from "./wall.module.css";

interface Props { v: WallHostView; cmd: (c: object) => void; onNew: () => void }

function Form({ onOpen, onCancel }: { onOpen: (c: object) => void; onCancel: () => void }) {
  const [prompt, setPrompt] = useState("");
  const [display, setDisplay] = useState<"cards" | "cloud">("cards");
  const [perPlayer, setPer] = useState(3);
  const [approve, setApprove] = useState(false);
  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); onOpen({ t: "wallOpen", prompt: prompt.trim(), display, perPlayer, approve }); }}>
      <label>{t("wall.prompt")}<input value={prompt} maxLength={200} onChange={(e) => setPrompt(e.target.value)} autoFocus /></label>
      <label>{t("wall.cards")} / {t("wall.cloud")}
        <select value={display} onChange={(e) => setDisplay(e.target.value as "cards" | "cloud")}>
          <option value="cards">{t("wall.cards")}</option>
          <option value="cloud">{t("wall.cloud")}</option>
        </select>
      </label>
      <label>{t("wall.perPlayer")}
        <select value={perPlayer} onChange={(e) => setPer(Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      </label>
      <label className={s.chk}><input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} /> {t("wall.approve")}</label>
      <div className={s.row}>
        <button className={hs.btn} type="submit">{t("wall.open")}</button>
        <button type="button" className={hs.btn2} onClick={onCancel}>{t("poll.cancel")}</button>
      </div>
    </form>
  );
}

export default function WallHost({ v, cmd, onNew }: Props) {
  const [editing, setEditing] = useState(false);
  const shown = v.posts.filter((p) => p.approved && !p.hidden);
  const pending = v.posts.filter((p) => !p.approved && !p.hidden);
  const cloud = useMemo(() => (v.display === "cloud" ? layoutCloud(wordCounts(shown.map((p) => p.text)), 1472, 600) : []), [v.display, shown.map((p) => p.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  let ctl: React.ReactNode = null;
  if (v.phase === "lobby" || v.phase === "closed") {
    ctl = (
      <>
        <button className={hs.btn} onClick={() => setEditing(true)} disabled={v.phase === "lobby" && v.players.length === 0}>{v.phase === "lobby" ? t("wall.open") : t("wall.new")}</button>
        {v.phase === "lobby" && <button className={hs.btn2} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>}
        {v.phase === "closed" && <button className={hs.btn2} onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("host.newGame")}</button>}
      </>
    );
  }
  if (v.phase === "open" || v.phase === "closed") {
    ctl = (
      <>
        {ctl}
        <button className={hs.btn2} onClick={() => cmd({ t: "wallDisplay", display: v.display === "cards" ? "cloud" : "cards" })}>{v.display === "cards" ? t("wall.cloud") : t("wall.cards")}</button>
        {v.phase === "open" && <button className={hs.btn} onClick={() => cmd({ t: "wallClose" })}>{t("wall.close")}</button>}
      </>
    );
  }
  const lobbyView = { ...v, title: t("wall.title") } as unknown as HostView;
  return (
    <>
      {v.phase === "lobby" ? (
        <Lobby v={lobbyView} cmd={cmd} />
      ) : (
        <Stage>
          <div className={s.wrap} data-testid="wall-stage" data-display={v.display}>
            <p className={s.q}>{v.prompt}</p>
            <span className={s.cnt}>{t("wall.count", { n: shown.length })}</span>
            {v.display === "cards" ? (
              <div className={s.cards}>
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
            {pending.length > 0 && (
              <div className={s.pending} data-testid="wall-pending">
                <b>{t("wall.pending")}</b>
                {pending.map((p) => (
                  <span key={p.id} className={s.pend}>
                    {p.text}
                    <button onClick={() => cmd({ t: "wallApprove", postId: p.id })}>{t("wall.approveBtn")}</button>
                    <button onClick={() => cmd({ t: "wallHide", postId: p.id, hidden: true })}>{t("wall.hide")}</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Stage>
      )}
      {editing && <div className={s.sheet}><Form onCancel={() => setEditing(false)} onOpen={(c) => { cmd(c); setEditing(false); }} /></div>}
      <div className={hs.ctl}>{ctl}</div>
    </>
  );
}
