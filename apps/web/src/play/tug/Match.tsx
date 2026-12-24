/** Kéo co on the phone: question after question at one's own pace, the clock, and where the rope is. Lazy. */
import { useEffect, useReducer, useRef, useState } from "react";
import type { TugAsk, TugPlayerView, TugResult } from "@harre/core";
import { soundPrefs } from "../../sound/prefs";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Ask } from "../ask/Ask";
import { ready } from "../ask/text";
import ps from "../play.module.css";
import { tugBus } from "./bus";
import { RopeBar } from "./End";
import { TugChip } from "./Tug";
import s from "./tug.module.css";

/** the screen: a question, what was sent, what came back */
interface Now { ask: TugAsk; sent: { value: string | string[]; elapsed: number } | null; result: TugResult | null; next: TugAsk | null; right: number }
type Act = { a: "view"; view: TugPlayerView } | { a: "send"; value: string | string[]; elapsed: number } | { a: "judged"; r: TugResult; next: TugAsk; right: number } | { a: "again"; n: string } | { a: "next" };
const fresh = (ask: TugAsk, right: number): Now => ({ ask, sent: null, result: null, next: null, right });

function step(x: Now | null, a: Act): Now | null {
  if (a.a === "view") {
    const run = a.view.run;
    if (!run?.ask) return x;
    if (!x) return fresh(run.ask, run.right);
    if (run.ask.n <= x.ask.n || x.result) return run.ask.n < x.ask.n ? fresh(run.ask, run.right) : x; // the server lost the last seconds: it decides
    // the answer arrived, but its result was lost with the line
    return x.sent && run.was?.n === x.ask.n ? { ...x, result: run.was, next: run.ask, right: run.right } : fresh(run.ask, run.right);
  }
  if (!x) return x;
  switch (a.a) {
    case "send": return { ...x, sent: { value: a.value, elapsed: a.elapsed } };
    case "judged": return a.r.n === x.ask.n && !x.result ? { ...x, result: a.r, next: a.next, right: a.right } : x;
    case "again": return a.n === String(x.ask.n) && !x.result ? { ...x, sent: null } : x;
    case "next": return x.next ? fresh(x.next, x.right) : x;
  }
}

export default function Match({ view, send, now }: { view: TugPlayerView; send: (m: object) => void; now: () => number }) {
  const [x, act] = useReducer(step, null, () => step(null, { a: "view", view }));
  const cur = useRef(x);
  cur.current = x;
  useEffect(() => {
    // a view comes after the line was lost: what has no result yet is sent again (a second one counts for nothing)
    const c = cur.current, ask = view.run?.ask;
    act({ a: "view", view });
    if (view.phase === "open" && view.paused === null && c?.sent && !c.result && ask?.n === c.ask.n) send({ t: "answer", qid: String(c.ask.n), ...c.sent });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => tugBus.on((m) => {
    if (m.t === "judged") {
      act({ a: "judged", r: { n: m.n, ok: m.ok, ...(m.key ? { key: m.key } : {}) }, next: m.next, right: m.right });
      if (soundPrefs().on) void import("../../sound/engine").then(({ sfx }) => sfx.play(m.ok ? "ph.good" : "ph.ok"));
    } else if (m.t === "rejected" && m.reason !== "stale") act({ a: "again", n: m.qid });
  }), []);
  const next = x?.next ?? x?.ask;
  useEffect(() => { if (next) ready(view.pack, [next.prompt, ...next.choices.map((c) => c.text)], [next.media, ...next.choices.map((c) => c.image), ...(next.ahead ?? [])]); }, [next, view.pack]);
  if (!x) return null;
  const stop = view.paused !== null;
  const top = (
    <header className={s.top}>
      <TugChip view={view} />
      <Clock end={view.closesAt} left={view.phase === "intro" ? view.closesAt - view.openAt : view.paused} now={now} />
      <span className={s.count} data-testid="tug-right">{t("tug.count", { n: x.right })}</span>
    </header>
  );
  return (
    <>
      {top}
      <RopeBar pos={view.pos} live />
      {view.phase === "intro" || stop ? (
        <div className={ps.mid} data-testid="tug-wait"><Avatar code={view.me.avatar} className={ps.me3d} /><p className={ps.big}>{stop ? t("tug.paused") : t("tug.ready")}</p></div>
      ) : null}
      {/* stays mounted while the clock stands still, so that nothing typed is lost */}
      <div className={s.hold} hidden={view.phase === "intro" || stop}>
        {view.phase !== "intro" && <Ask key={x.ask.n} ask={x.ask} pack={view.pack} off={stop} sent={!!x.sent} result={x.result} onNext={() => act({ a: "next" })}
          onSend={(value, elapsed) => { act({ a: "send", value, elapsed }); send({ t: "answer", qid: String(x.ask.n), value, elapsed }); }} />}
      </div>
    </>
  );
}

/** minutes and seconds left; `left` = it stands still there */
function Clock({ end, left, now }: { end: number; left: number | null; now: () => number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (left !== null) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [left]);
  const secs = Math.max(0, Math.ceil((left ?? end - now()) / 1000));
  return <b className={s.clock} data-low={(left === null && secs <= 10) || undefined} data-testid="tug-clock">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</b>;
}
