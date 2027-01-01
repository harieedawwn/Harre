/** Duels on the projector (docs/spec/modes.md "cup"): the lobby where the fighters are drawn, then one stage from the first bracket to the champion. */
import { useEffect, useRef, useState } from "react";
import { enough, type CupHostView } from "@harre/core";
import { t } from "../../text/t";
import { Invite } from "../Screens";
import { Ctl, Sec } from "../shell/Shell";
import type { ModeScreenProps } from "../modes";
import { useSeconds, type Now } from "./clock";
import { CupLobby } from "./Lobby";
import { DuelStage } from "./Stage";
import { Swap } from "./Swap";
import s from "./cup.module.css";

export default function Cup(p: ModeScreenProps & { v: CupHostView; busy?: boolean }) {
  const { v, cmd, now } = p, drawn = useRef(false);
  if (v.phase === "lobby") drawn.current = true; // this page has seen the line: the tree grows out of it
  if (v.phase === "lobby") {
    const one = v.line.length === 1, low = v.fit < 5, first = v.line.length > 1 && !low && !enough(v.list.map((q: CupHostView["list"][number]) => q.level), v.line.length, v.cfg);
    return (
      <>
        <CupLobby v={v} cmd={cmd} quizId={p.quizId} />
        <Ctl primary={{ label: t("cup.start"), onClick: () => cmd({ t: "start" }), disabled: one || low || first || !v.line.length }}>
          <Invite code={v.code} />
          {(one || low || first) && <span className={s.why} role="status">{first ? t("cup.firstLow") : one ? t("cup.missing", { n: 1 }) : t("cup.fitLow", { n: v.fit })}</span>}
        </Ctl>
      </>
    );
  }
  return <Running {...p} drawn={drawn.current} />;
}

function Running({ drawn, v, cmd, now, onAgain, onMode, onQuiz, onKeep }: ModeScreenProps & { v: CupHostView; drawn: boolean }) {
  const [swap, setSwap] = useState(false);
  const [look, setLook] = useState(false);
  const early = v.phase === "bracket" || v.phase === "wait";
  useEffect(() => { if (!early) setSwap(false); }, [early]);
  const over = v.phase === "podium" || v.phase === "ended";
  const next = () => cmd({ t: "next" });
  const paused = v.pausedAt !== null, onTree = v.phase === "bracket" || v.phase === "advance", can = !onTree && (paused || (over && v.cfg.champion));
  useEffect(() => { if (!can) setLook(false); }, [can]);
  const see = can && <Sec onClick={() => setLook(!look)}>{t(look ? "cup.hideTree" : "cup.showTree")}</Sec>;
  const pause = (on: boolean) => cmd({ t: "cupPause", on });
  let ctl;
  if (over) ctl = <Ctl primary={{ label: t("end.again"), onClick: onAgain }}><span className={s.wide}>{see}</span><Sec onClick={onMode}>{t("end.otherMode")}</Sec><Sec onClick={onQuiz}>{t("end.otherQuiz")}</Sec>{onKeep && <Sec onClick={onKeep}>{t("lib.save")}</Sec>}</Ctl>;
  else if (paused) ctl = <Ctl primary={{ label: t("cup.resume"), onClick: () => pause(false) }}>{see}{early && <Sec onClick={() => setSwap(true)}>{t("cup.swap")}</Sec>}<Stop cmd={cmd} /></Ctl>;
  else if (v.phase === "bracket" || v.phase === "wait" || v.phase === "enter" || v.phase === "advance")
    ctl = (
      <Ctl primary={{ label: t(v.phase === "bracket" ? "cup.go" : v.phase === "wait" ? "cup.giveWin" : v.phase === "enter" ? "cup.skipEnter" : "q.hostNext"), onClick: next, keys: v.phase !== "wait" }}>
        <Sec onClick={() => pause(true)}>{t("cup.pause")}</Sec>
        {early && <Sec onClick={() => setSwap(true)}>{t("cup.swap")}</Sec>}
        <Stop cmd={cmd} />
        {v.phase === "bracket" && v.until !== null && <Starts v={v} now={now} />}
      </Ctl>
    );
  else ctl = <Ctl primary={{ label: t("cup.pause"), onClick: () => pause(true) }}>{(v.phase === "open" || v.phase === "result") && <Sec disabled={v.phase !== "open"} onClick={() => cmd({ t: "skip" })}>{t("cup.skip")}</Sec>}<Stop cmd={cmd} /></Ctl>;
  return (
    <>
      <DuelStage v={v} now={now} cmd={cmd} look={look && can} drawn={drawn} />
      {swap && early && <Swap v={v} cmd={cmd} close={() => setSwap(false)} />}
      {ctl}
    </>
  );
}
const Starts = ({ v, now }: { v: CupHostView; now: Now }) => <span className={s.why}>{t("cup.startsIn", { n: useSeconds(v, now, v.until) })}</span>;

/** a whole tournament hangs on it: asks once more in the same place */
function Stop({ cmd }: { cmd: (c: object) => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(id);
  }, [sure]);
  return <Sec onClick={() => (sure ? cmd({ t: "cupStop" }) : setSure(true))}>{t(sure ? "cup.stopSure" : "cup.stop")}</Sec>;
}
