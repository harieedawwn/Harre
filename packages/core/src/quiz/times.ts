/** The answering times a question can have: the ones the user made a countdown track for. A new length = one number here and its track in apps/web/src/sound/music/plan.ts. */
export const TIMES: readonly number[] = [10, 15, 20, 25, 30];
/** seconds of an older quiz or a foreign file → the nearest time on offer */
export const nearTime = (secs: number): number => TIMES.reduce((a, b) => (Math.abs(b - secs) <= Math.abs(a - secs) ? b : a));
/** a quiz that was stored before the times were fixed */
export const onOffer = <T extends { questions: { timeMs: number }[] }>(quiz: T): T => ({ ...quiz, questions: quiz.questions.map((q) => ({ ...q, timeMs: nearTime(q.timeMs / 1000) * 1000 })) });
