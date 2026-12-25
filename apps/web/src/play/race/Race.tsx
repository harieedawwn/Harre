/** Đường đua on the phone. A runner has question after question, the own place and the way so far; everybody else the leaders and the emotes. Lazy. */
import { useEffect, useState } from "react";
import type { RacePlayerView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { useField, type Field } from "../../net/strides";
import { Ask } from "../ask/Ask";
import { useFlow } from "../ask/flow";
import { Cheer } from "../cup/Cup";
import ps from "../play.module.css";
import s from "./race.module.css";

interface P { view: RacePlayerView; send: (m: object) => void; now: () => number }
/** how often the places are read */
const LOOK_MS = 400;

export function RacePlay(p: P) {
  const v = p.view;
  if (v.phase !== "intro" && v.phase !== "open") return <End view={v} />;
  return <Track {...p} />;
}

function Track({ view, send, now }: P) {
  const field = useField(view);
  const mine = view.runners.find((r) => r.id === view.me.id);
  return mine && mine.done === null && view.run?.ask ? <Runner view={view} send={send} now={now} field={field} /> : <Watch view={view} send={send} now={now} field={field} />;
}

/** the places right now, looked at a few times a second */
function usePlaces(field: Field, now: () => number) {
  const [, look] = useState(0);
  useEffect(() => {
    const id = setInterval(() => look((n) => n + 1), LOOK_MS);
    return () => clearInterval(id);
  }, []);
  return field.now(now());
}

/** a projector that only reloads is back before anybody should hear of it (play/App.tsx) */
function useAway(view: RacePlayerView) {
  const [away, set] = useState(false), gone = !!view.away;
  useEffect(() => {
    if (!gone) return set(false);
    const id = setTimeout(() => set(true), 2500);
    return () => clearTimeout(id);
  }, [gone]);
  return away;
}

function Runner({ view, send, now, field }: P & { field: Field }) {
  // without the projector everything stands still, as in a pause
  const away = useAway(view);
  const stop = view.pausedAt !== null || !!view.away, wait = view.phase === "intro" || view.pausedAt !== null || away;
  const flow = useFlow(view, view.run, view.phase === "open" && !stop, view.pack, send), x = flow.x;
  if (!x) return null;
  return (
    <>
      <Way view={view} now={now} field={field} right={x.right} />
      {wait && <div className={ps.mid} data-testid="race-wait"><Avatar code={view.me.avatar} className={ps.me3d} /><p className={ps.big}>{t(view.phase === "intro" ? "race.ready" : "race.paused")}</p></div>}
      {/* stays mounted while everything stands still, so that nothing typed is lost */}
      <div className={s.hold} hidden={wait}>
        {view.phase !== "intro" && <Ask key={x.ask.n} ask={x.ask} pack={view.pack} off={stop} sent={!!x.sent} result={x.result} onNext={flow.next} onSend={flow.answer} />}
      </div>
    </>
  );
}
/** own place, right answers, and a thin bar: the way so far */
function Way({ view, now, field, right }: { view: RacePlayerView; now: () => number; field: Field; right: number }) {
  const me = usePlaces(field, now).find((q) => q.r.id === view.me.id);
  if (!me) return null;
  return (
    <>
      <header className={s.top}><b data-testid="race-place">{view.phase === "intro" ? "" : t("race.place", { n: me.place })}</b><span data-testid="race-right">{t("tug.count", { n: right })}</span></header>
      <div className={s.bar} data-testid="race-bar"><i style={{ transform: `scaleX(${Math.min(1, me.x / field.track)})` }} /></div>
    </>
  );
}

function Watch({ view, send, now, field }: P & { field: Field }) {
  const rows = usePlaces(field, now), mine = rows.find((q) => q.r.id === view.me.id), on = view.phase === "open";
  return (
    <>
      <div className={s.watch} data-testid="race-watch">
        <Avatar code={view.me.avatar} mood={mine ? "laugh" : "smile"} className={ps.me3d} />
        {mine && <><p className={ps.big}>{t("race.finish")}</p><p className={ps.pts}>{t("race.place", { n: mine.place })}</p></>}
        {!mine && view.pausedAt !== null && <p className={ps.big}>{t("race.paused")}</p>}
        {!mine && <ol className={s.lead} data-testid="race-leaders">{rows.slice(0, 3).map((q, i) => <li key={i}>{on && <b>{q.place}</b>}<span>{q.r.name}</span></li>)}</ol>}
      </div>
      <Cheer send={send} />
    </>
  );
}

function End({ view }: { view: RacePlayerView }) {
  if (view.held) return <div className={ps.mid}><Avatar code={view.me.avatar} className={ps.me3d} /><p className={ps.big}>{t("picker.phoneLookUp")}</p></div>;
  const ran = view.place > 0;
  return (
    <>
      {ran && view.place <= 3 && <i className={ps.wash} />}
      <div className={ps.mid} data-testid="race-end">
        <Avatar code={view.me.avatar} mood={ran && view.place <= 3 ? "laugh" : "smile"} className={ps.me3d} />
        {ran ? (
          <>
            <p className={ps.pts}>{t("race.place", { n: view.place })}</p>
            {view.run && view.run.n > 0 && <p className={ps.sub}>{t("tug.mine", { right: view.run.right, n: view.run.n })}</p>}
          </>
        ) : <ol className={s.lead}>{view.top.map((q, i) => <li key={i}><b>{q.place}</b><span>{q.name}</span></li>)}</ol>}
        {view.phase === "ended" && <p className={ps.sub}>{t("podium.phoneEnded")}</p>}
      </div>
    </>
  );
}
