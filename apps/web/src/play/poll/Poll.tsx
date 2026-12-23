/** Phone for a live poll: letter pads only (the question and options are on the projector). One ballot, final. */
import { useEffect, useState } from "react";
import type { PollPlayerView } from "@harre/core";
import { t } from "../../text/t";
import { Pad } from "../../ui/base";
import ps from "../play.module.css";

export function PollPlay({ view, send }: { view: PollPlayerView; send: (m: object) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [sent, setSent] = useState<number[] | null>(view.mine);
  useEffect(() => { setSent(view.mine); setPicked([]); }, [view.mine, view.round]);
  const center = (text: string) => <div className={ps.mid}><p className={ps.big}>{text}</p></div>;
  if (view.phase === "lobby") return center(t("poll.phoneWait"));
  if (view.phase === "ended") return center(t("podium.phoneEnded"));
  const done = sent !== null;
  const vote = (o: number[]) => { setSent(o); send({ t: "vote", options: o }); };
  return (
    <>
      {done && <p className={ps.note}>{t("poll.phoneDone")}</p>}
      {view.phase === "closed" && !done && <p className={ps.note}>{t("poll.phoneClosed")}</p>}
      <div className={ps.pads} data-n={view.options} data-testid="poll-pads">
        {Array.from({ length: view.options }, (_, i) => (
          <Pad
            key={i}
            i={i}
            label={"ABCDEF"[i]!}
            disabled={done || view.phase !== "open"}
            me={done && sent!.includes(i)}
            dim={done && !sent!.includes(i)}
            pressed={view.multi && !done ? picked.includes(i) : undefined}
            onPick={() => (view.multi ? setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i])) : vote([i]))}
          />
        ))}
      </div>
      {view.multi && !done && view.phase === "open" && <button className={ps.btn} data-confirm disabled={!picked.length} onClick={() => vote(picked)}>{t("poll.phoneSend")}</button>}
    </>
  );
}
