/**
 * For modes built on the classic flow (team, tug, race, cup): the engine runs the questions, the mode adds its own
 * state and views. A mode scores a question when it is left behind (at the board, or on a skip), so nothing on the
 * wire shows who was right before the reveal.
 */
import type { AnyPlayerView, Phase, PlayerView } from "../../protocol.js";
import type { Question } from "../../quiz/schema.js";
import type { Out, Step } from "../types.js";
import { enterPodium, scored, TELL_MS, type ClassicState } from "./reducer.js";

/** Messages the engine built with a plain classic view get the mode's own view, rank and total. */
export function patchOut(out: readonly Out[], view: (id: string) => AnyPlayerView | null): Out[] {
  return out.map((o) => {
    if (!("msg" in o)) return o;
    const m = o.msg;
    if (m.t === "welcome") return { ...o, msg: { ...m, view: view(m.playerId) ?? m.view } };
    if (m.t === "view") return { ...o, msg: { ...m, view: view(m.view.me.id) ?? m.view } };
    if (m.t === "you" && typeof o.to === "object") {
      const you = (view(o.to.player) as PlayerView | null)?.you;
      return you ? { ...o, msg: { ...m, rank: you.rank, total: you.total } } : o;
    }
    return o;
  });
}

const JUDGED: ReadonlySet<Phase> = new Set(["closed", "reveal", "explain"]);
/** The scored question that this step leaves behind (answers are in `prev`), or null. */
export function leftQuestion(prev: ClassicState, next: ClassicState): Question | null {
  const qq = prev.quiz.questions[prev.qi];
  return qq && scored(qq) && JUDGED.has(prev.phase) && !JUDGED.has(next.phase) ? qq : null;
}

/** The mode decided the game on a skipped question: go to the podium instead of the next intro. */
export function stopIfFinished(n: ClassicState, step: Step<ClassicState>, now: number): Step<ClassicState> {
  if (!n.finish || (n.phase !== "intro" && n.phase !== "boost")) return step;
  const out: Out[] = [];
  enterPodium(n, now, out);
  return { ...step, out, alarmAt: now + TELL_MS, hardAlarmAt: now + TELL_MS };
}
