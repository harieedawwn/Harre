/** Phone for the wall: one text box. Prompt and posts live on the projector. */
import { useEffect, useState } from "react";
import type { WallPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";

const WALL_MAX = 140; // = core WALL_MAX; not imported so the phone bundle stays free of zod

export function WallPlay({ view, send, now }: { view: WallPlayerView; send: (m: object) => void; now: () => number }) {
  const [text, setText] = useState("");
  const [, tick] = useState(0);
  // a new post (left shrinks) clears the box; the server's gap shows as a countdown
  useEffect(() => setText(""), [view.left, view.round]);
  const wait = Math.max(0, view.nextAt - now());
  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => tick((x) => x + 1), Math.min(wait, 500));
    return () => clearTimeout(id);
  });
  const center = (text2: string) => <div className={ps.mid}><p className={ps.big}>{text2}</p></div>;
  if (view.phase === "lobby") return center(t("wall.phoneWait"));
  if (view.phase === "ended") return center(t("podium.phoneEnded"));
  if (view.phase === "closed") return center(t("wall.phoneClosed"));
  const secs = Math.ceil(wait / 1000);
  const off = view.left === 0 || secs > 0 || !text.trim();
  return (
    <form className={ps.form} onSubmit={(e) => { e.preventDefault(); if (!off) send({ t: "post", text }); }}>
      <textarea className={ps.input} rows={4} maxLength={WALL_MAX} placeholder={t("wall.phonePlaceholder")} value={text} onChange={(e) => setText(e.target.value)} disabled={view.left === 0} data-testid="wall-input" />
      <p className={ps.note}>{view.left === 0 ? t("wall.phoneNone") : secs > 0 ? t("wall.phoneWaitSecs", { n: secs }) : t("wall.phoneLeft", { n: view.left })}{view.approve && view.left < 99 ? ` · ${t("wall.phoneSentPending")}` : ""}</p>
      <button className={ps.btn} type="submit" disabled={off}>{t("wall.phoneSend")}</button>
    </form>
  );
}
