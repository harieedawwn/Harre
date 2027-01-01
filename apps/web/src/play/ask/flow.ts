/** Question after question at one's own pace (tug, race): what is on the screen, what was sent, what came back. Survives a lost line. */
import { useEffect, useReducer, useRef } from "react";
import type { TugAsk, TugResult } from "@harre/core";
import { soundPrefs } from "../../sound/prefs";
import { tugBus } from "../tug/bus";
import { ready } from "./text";

/** the player's part of the view */
export interface OwnRun { n: number; right: number; ask?: TugAsk; was?: TugResult }
interface Now { ask: TugAsk; sent: { value: string | string[]; elapsed: number } | null; result: TugResult | null; next: TugAsk | null; right: number }
type Act = { a: "view"; run?: OwnRun } | { a: "send"; value: string | string[]; elapsed: number } | { a: "judged"; r: TugResult; next: TugAsk; right: number } | { a: "again"; n: string } | { a: "next" };
const same = (a: TugAsk, b: TugAsk) => a.n === b.n && a.prompt === b.prompt && a.choices.every((c, i) => c.text === b.choices[i]?.text && c.image === b.choices[i]?.image);
const fresh = (ask: TugAsk, right: number): Now => ({ ask, sent: null, result: null, next: null, right });

function step(x: Now | null, a: Act): Now | null {
  if (a.a === "view") {
    const run = a.run;
    if (!run?.ask) return x;
    // what the room will take an answer to next: the question here, or the one behind "Câu tiếp"
    if (x && same(run.ask, x.next ?? x.ask)) return x;
    // the answer arrived, but its result was lost with the line
    if (x?.sent && !x.result && run.ask.n === x.ask.n + 1 && run.was?.n === x.ask.n) return { ...x, result: run.was, next: run.ask, right: run.right };
    // a server restart forgot the last seconds, or this is another match: the room decides
    return fresh(run.ask, run.right);
  }
  if (!x) return x;
  switch (a.a) {
    case "send": return { ...x, sent: { value: a.value, elapsed: a.elapsed } };
    case "judged": return a.r.n === x.ask.n && !x.result ? { ...x, result: a.r, next: a.next, right: a.right } : x;
    case "again": return a.n === String(x.ask.n) && !x.result ? { ...x, sent: null } : x;
    case "next": return x.next ? fresh(x.next, x.right) : x;
  }
}

/** @param taking the room takes answers now @param stays "stale" may also mean that there was nothing to open with the answer (tea): the question is still the one */
export function useFlow(view: object, run: OwnRun | undefined, taking: boolean, pack: string | null, send: (m: object) => void, stays = false) {
  const [x, act] = useReducer(step, null, () => step(null, { a: "view", run }));
  const cur = useRef(x);
  cur.current = x;
  useEffect(() => {
    // a view comes after the line was lost: what has no result yet is sent again (a second one counts for nothing)
    const c = cur.current, ask = run?.ask;
    act({ a: "view", run });
    if (taking && c?.sent && !c.result && ask && same(ask, c.ask)) send({ t: "answer", qid: String(c.ask.n), ...c.sent });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => tugBus.on((m) => {
    if (m.t === "judged") {
      act({ a: "judged", r: { n: m.n, ok: m.ok, ...(m.key ? { key: m.key } : {}) }, next: m.next, right: m.right });
      if (soundPrefs().on) void import("../../sound/engine").then(({ sfx }) => sfx.play(m.ok ? "ph.good" : "ph.ok"));
    } else if (m.t === "rejected" && (stays || m.reason !== "stale")) act({ a: "again", n: m.qid });
  }), []);
  const next = x?.next ?? x?.ask;
  useEffect(() => { if (next) ready(pack, [next.prompt, ...next.choices.map((c) => c.text)], [next.media, ...next.choices.map((c) => c.image), ...(next.ahead ?? [])]); }, [next, pack]);
  return {
    x,
    next: () => act({ a: "next" }),
    answer: (value: string | string[], elapsed: number) => { act({ a: "send", value, elapsed }); if (cur.current) send({ t: "answer", qid: String(cur.current.ask.n), value, elapsed }); },
  };
}
