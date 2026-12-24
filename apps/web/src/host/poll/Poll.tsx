/** Live poll on the projector: bars grow with expo-out easing (CSS transform only). Anonymous: counts only. */
import { useState } from "react";
import type { HostView, PollHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { Icon } from "../../ui/Icon";
import { nb } from "../Words";
import { Invite, Lobby } from "../Screens";
import { Switch } from "../shell/Menu";
import { Ctl, Sec } from "../shell/Shell";
import { ToolSheet } from "../shell/ToolSheet";
import ts from "../shell/tool.module.css";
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
    <form id="tool-form" className={ts.form} onSubmit={(e) => { e.preventDefault(); if (clean.length >= 2) onOpen({ t: "pollOpen", prompt: prompt.trim(), options: clean, multi }); }}>
      <label>{t("poll.prompt")}<input value={prompt} maxLength={200} onChange={(e) => setPrompt(e.target.value)} autoFocus /></label>
      <div className={ts.row}>
        {Object.entries({ abcd: "poll.presetABCD", yesno: "poll.presetYesNo", n15: "poll.preset15" } as const).map(([k, key]) => (
          <button type="button" key={k} className={ts.preset} onClick={() => setOpts([...PRESETS[k]!(), "", "", "", "", "", ""].slice(0, 6))}>{t(key)}</button>
        ))}
      </div>
      {opts.map((o, i) => (
        <div key={i} className={ts.opt} data-i={i}><b>{"ABCDEF"[i]}</b><input aria-label={t("poll.optionN", { n: i + 1 })} placeholder={t("poll.optionN", { n: i + 1 })} value={o} maxLength={80} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} /></div>
      ))}
      {opts.length < 6 && <button type="button" className={ts.preset} onClick={() => setOpts([...opts, ""])}><Icon n="plus" size={18} />{t("editor.addChoice")}</button>}
      <Switch label={t("poll.multi")} on={multi} onChange={setMulti} />
      <Ctl primary={{ label: t("poll.open"), form: "tool-form", disabled: clean.length < 2 }}><Sec onClick={onCancel}>{t("poll.cancel")}</Sec></Ctl>
    </form>
  );
}

export default function PollHost({ v, cmd, onNew }: Props) {
  const [editing, setEditing] = useState(false);
  const total = v.counts.reduce((a, b) => a + b, 0);
  const long = v.options.some((o) => o.length > 40); // one size for the whole list
  const max = Math.max(1, ...v.counts);
  const close = <Sec onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("end.close")}</Sec>;
  if (editing) return <ToolSheet title={t("poll.new")}><Form onCancel={() => setEditing(false)} onOpen={(c) => { cmd(c); setEditing(false); }} /></ToolSheet>;
  return (
    <>
      {v.phase === "lobby" ? (
        <Lobby v={{ ...v, players: v.players as HostView["players"] }} title={t("poll.title")} cmd={cmd} />
      ) : (
        <Stage fluid>
          <div className={s.wrap} data-testid="poll-stage" data-phase={v.phase}>
            <p className={s.q} data-long={v.prompt.length > 90 || undefined}>{nb(v.prompt)}</p>
            <ul className={s.rows} style={{ ["--n" as string]: v.options.length }}>
              {v.options.map((o, i) => (
                <li key={i} className={s.row2} data-i={i} style={{ ["--cc" as string]: `var(--c${i + 1})` }} data-testid="poll-row">
                  <span className={s.letter}>{"ABCDEF"[i]}</span>
                  <span className={s.otext} data-long={long || undefined}>{o}</span>
                  <span className={s.track}><i style={{ ["--p" as string]: (v.counts[i] ?? 0) / max }} /></span>
                  <b className={s.n} data-testid="poll-count">{v.counts[i]}</b>
                </li>
              ))}
            </ul>
            <p className={s.foot}>{v.phase === "open" ? t("poll.voted", { n: v.voted, total: v.connected }) : t("poll.total", { n: total })}</p>
          </div>
        </Stage>
      )}
      {v.phase === "lobby" && <Ctl primary={{ label: t("poll.new"), onClick: () => setEditing(true) }}><Invite code={v.code} /></Ctl>}
      {v.phase === "open" && <Ctl primary={{ label: t("poll.close"), onClick: () => cmd({ t: "pollClose" }) }} />}
      {v.phase === "closed" && <Ctl primary={{ label: t("poll.again"), onClick: () => setEditing(true) }}>{close}</Ctl>}
      {v.phase === "ended" && <Ctl primary={{ label: t("host.newGame"), onClick: onNew }} />}
    </>
  );
}
