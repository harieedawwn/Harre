/** Live poll on the projector: bars grow with expo-out easing (CSS transform only). Anonymous: counts only. */
import { useState } from "react";
import type { HostView, PollHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { Lobby } from "../Screens";
import hs from "../host.module.css";
import s from "./poll.module.css";

interface Props { v: PollHostView; cmd: (c: object) => void; onNew: () => void }

const PRESETS: Record<string, () => string[]> = {
  abcd: () => ["A", "B", "C", "D"],
  yesno: () => [t("poll.yes"), t("poll.no")],
  n15: () => ["1", "2", "3", "4", "5"],
};

function Form({ onOpen, onCancel }: { onOpen: (c: object) => void; onCancel: () => void }) {
  const [prompt, setPrompt] = useState("");
  const [opts, setOpts] = useState<string[]>(["", "", "", ""]);
  const [multi, setMulti] = useState(false);
  const clean = opts.map((o) => o.trim()).filter(Boolean);
  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); if (clean.length >= 2) onOpen({ t: "pollOpen", prompt: prompt.trim(), options: clean, multi }); }}>
      <label>{t("poll.prompt")}<input value={prompt} maxLength={200} onChange={(e) => setPrompt(e.target.value)} autoFocus /></label>
      <div className={s.presets}>
        {Object.entries({ abcd: "poll.presetABCD", yesno: "poll.presetYesNo", n15: "poll.preset15" } as const).map(([k, key]) => (
          <button type="button" key={k} className={hs.btn2} onClick={() => setOpts([...PRESETS[k]!(), "", "", "", "", "", ""].slice(0, 6))}>{t(key)}</button>
        ))}
      </div>
      {opts.map((o, i) => (
        <input key={i} aria-label={t("poll.optionN", { n: i + 1 })} placeholder={t("poll.optionN", { n: i + 1 })} value={o} maxLength={80} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
      ))}
      {opts.length < 6 && <button type="button" className={hs.small} onClick={() => setOpts([...opts, ""])}>+</button>}
      <label className={s.chk}><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> {t("poll.multi")}</label>
      <div className={s.row}>
        <button className={hs.btn} type="submit" disabled={clean.length < 2}>{t("poll.open")}</button>
        <button type="button" className={hs.btn2} onClick={onCancel}>{t("poll.cancel")}</button>
      </div>
    </form>
  );
}

export default function PollHost({ v, cmd, onNew }: Props) {
  const [editing, setEditing] = useState(false);
  const total = v.counts.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...v.counts);
  let ctl: React.ReactNode = null;
  if (v.phase === "lobby" || v.phase === "closed") {
    ctl = (
      <>
        <button className={hs.btn} onClick={() => setEditing(true)} disabled={v.phase === "lobby" && v.players.length === 0}>{v.phase === "lobby" ? t("poll.open") : t("poll.again")}</button>
        {v.phase === "lobby" && <button className={hs.btn2} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>}
        {v.phase === "closed" && <button className={hs.btn2} onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("host.newGame")}</button>}
      </>
    );
  } else if (v.phase === "open") ctl = <button className={hs.btn} onClick={() => cmd({ t: "pollClose" })}>{t("poll.close")}</button>;
  else ctl = <button className={hs.btn} onClick={onNew}>{t("host.newGame")}</button>;
  const lobbyView = { ...v, title: t("poll.title") } as unknown as HostView;
  return (
    <>
      {v.phase === "lobby" ? (
        <Lobby v={lobbyView} cmd={cmd} />
      ) : (
        <Stage>
          <div className={s.wrap} data-testid="poll-stage" data-phase={v.phase}>
            <p className={s.q}>{v.prompt}</p>
            <ul className={s.rows}>
              {v.options.map((o, i) => (
                <li key={i} className={s.row2} style={{ ["--cc" as string]: `var(--c${(i % 4) + 1})` }} data-testid="poll-row">
                  <span className={s.letter}>{"ABCDEF"[i]}</span>
                  <span className={s.otext} data-long={o.length > 40 || undefined}>{o}</span>
                  <span className={s.track}><i style={{ ["--p" as string]: (v.counts[i] ?? 0) / max }} /></span>
                  <b className={s.n} data-testid="poll-count">{v.counts[i]}</b>
                </li>
              ))}
            </ul>
            <p className={s.foot}>{v.phase === "open" ? t("poll.voted", { n: v.voted, total: v.connected }) : t("poll.total", { n: total })}</p>
          </div>
        </Stage>
      )}
      {editing && <div className={s.sheet}><Form onCancel={() => setEditing(false)} onOpen={(c) => { cmd(c); setEditing(false); }} /></div>}
      <div className={hs.ctl}>{ctl}</div>
    </>
  );
}
