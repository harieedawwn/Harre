/** The end of a race in words: time or way, and which film it deserves (host/film/story.ts). */
import type { RaceHostView, Racer } from "@harre/core";
import { t } from "../../text/t";
import type { Act, Person, Story, StoryId } from "../film/story";

const secs = (ms: number) => t("race.secs", { n: (ms / 1000).toFixed(1).replace(".", ",") });
export const timeOf = (v: Pick<RaceHostView, "openAt" | "track">, r: Pick<Racer, "done" | "x">) => (r.done === null ? t("race.way", { n: Math.min(99, Math.floor((100 * r.x) / v.track)) }) : secs(r.done - v.openAt));

/** a win by less than this is a close one, by more a lonely one (share of the winner's time) */
const CLOSE_MS = 700, FAR = 0.12;
export function raceStory(v: RaceHostView, person: (p: { id: string; name: string }) => Person, done: (id: StoryId, acts: Act[], line?: string) => Story): Story {
  const [a, b] = v.runners;
  const acts = v.runners.slice(0, 3).map((r) => ({ place: r.place, name: r.name, people: [person(r)], score: timeOf(v, r) }));
  if (!a) return done("none", acts);
  const own = (a.done ?? v.closesAt) - v.openAt, gap = a.done !== null && b?.done != null ? b.done - a.done : null;
  if (b && a.place === b.place) return { ...done("close", acts, t("film.even")), even: true };
  if (gap !== null && gap <= CLOSE_MS) return done("close", acts, t("film.close", { n: secs(Math.max(100, gap)) }));
  if (a.low >= Math.max(4, Math.ceil(v.runners.length / 2))) return done("comeback", acts, t("film.comeback", { n: a.low }));
  if (gap !== null && gap >= FAR * own) return done("runaway", acts, t("film.runaway", { n: secs(gap) }));
  return done("classic", acts);
}
