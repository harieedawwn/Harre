/**
 * The film after the last question, as data: every variation is a list of shots. film.ts plays them; nothing here knows three.js.
 * Metres and seconds. The camera stays on the audience's side of the stage (azimuth 0 = from the front, + = from the right).
 */
import type { CueId } from "../../../sound";
import type { Expression } from "../../../three/avatars";

export type StoryId = "classic" | "close" | "comeback" | "runaway" | "team";
/** p1 p2 p3 = who came first, second, third (one person or a few of a team); top = everybody in first place; rest = the others; all */
export type Who = "p1" | "p2" | "p3" | "top" | "rest" | "all";
export interface Cam {
  /** point looked at */
  at: readonly [number, number, number];
  az: number;
  el: number;
  /** metres that fill the height of the frame */
  m: number;
}
export type Clip = string;
/** what somebody does at a moment of the shot */
export interface Beat {
  t: number;
  who?: Who;
  clip?: Clip;
  fade?: number;
  speed?: number;
  /** a face, or `joy`: the winner's own way of being happy */
  expr?: Expression | "joy";
  look?: "cam" | "p1" | "p2" | "down" | "ahead";
  /** heading in radians to turn to; 0 = the audience */
  turn?: number;
  /** out of the dark (0) or into it (1) */
  shade?: number;
  sound?: CueId;
  kick?: number;
  confetti?: number;
}
export interface Actor {
  who: Who;
  x?: number;
  z?: number;
  h?: number;
  /**
   * enter = walks to the mark and strikes a pose, each in their own way (the sound of the place on that frame); walk / run = moves by `go`; aisle = two rows along the way;
   * march = the class coming on; photo = the arrangement of the last picture
   */
  how?: "enter" | "walk" | "run" | "aisle" | "march" | "photo" | "wedge" | "line";
  go?: readonly [number, number];
  speed?: number;
  clip?: Clip;
  expr?: Expression;
  look?: Beat["look"];
  shade?: number;
}
export interface Shot {
  id: string;
  len: number;
  /** from → to, one slow move per shot */
  cam: readonly [Cam, Cam];
  fov?: number;
  /** metres that must fit across the frame, whatever its shape */
  wide?: number;
  /** the part of the screen the subject is framed in; the words have the other side */
  side?: "left" | "right" | "mid";
  cast: readonly Actor[];
  beats?: readonly Beat[];
  /** seconds acted before the cut, so that people are already moving */
  pre?: number;
  /** who the words are about, when they come, and `line` = the sentence that tells why this film is this film */
  words?: { who?: Who; t?: number; line?: boolean; low?: boolean; versus?: boolean };
  /** the page's ground: out of focus (px), and how dark */
  blur?: number;
  dark?: number;
  /** the picture is taken at this second */
  photo?: number;
}

const march = (len: number, az = -9, el = 3): Shot => ({
  id: "march", len, fov: 24, pre: 1.2, blur: 3,
  cam: [{ at: [0, 0.68, 2.6], az, el, m: 1.7 }, { at: [0, 0.74, 4.5], az: az / 3, el: el / 2, m: 1.3 }],
  cast: [{ who: "rest", how: "march" }],
});
/** third: eye level, whole figure on the left */
const third = (len: number): Shot => ({
  id: "third", len, fov: 20, side: "left", pre: 0.45, blur: 6,
  cam: [{ at: [0, 0.66, 0], az: -20, el: 3, m: 1.95 }, { at: [0, 0.68, 0], az: -15, el: 2, m: 1.62 }],
  cast: [{ who: "p3", how: "enter" }],
  words: { who: "p3", t: 0.9 },
});
/** second: from below, waist up, on the right */
const second = (len: number): Shot => ({
  id: "second", len, fov: 24, side: "right", pre: 0.45, blur: 6,
  cam: [{ at: [0, 0.8, 0], az: 24, el: -7, m: 1.3 }, { at: [0, 0.83, 0], az: 17, el: -9, m: 1.06 }],
  cast: [{ who: "p2", how: "enter" }],
  words: { who: "p2", t: 0.9 },
});
/** the winner's face; the change comes at `at` */
const face = (len: number, at: number, before: Expression, extra: Partial<Shot> = {}): Shot => ({
  id: "face", len, fov: 18, side: "left", wide: 1, blur: 16, // wide: the hat ends before the name begins
  cam: [{ at: [0, 0.8, 0], az: -9, el: 1, m: 1.08 }, { at: [0, 0.82, 0], az: -5, el: 0, m: 0.86 }],
  cast: [{ who: "p1", clip: "Idle", expr: before, look: "down" }],
  beats: [
    { t: at - 0.3, who: "p1", look: "cam", expr: "surprised" },
    { t: at, who: "p1", clip: "Startled", fade: 0.12, sound: "end.place1", kick: 0.8 },
    { t: at + 0.42, who: "p1", expr: "joy" },
  ],
  words: { who: "p1", t: at },
  ...extra,
});
/** the biggest single figure of the film: from below, legs behind the caption */
const hero = (len: number, extra: Partial<Shot> = {}): Shot => ({
  id: "hero", len, fov: 28, blur: 8, wide: 2.2,
  cam: [{ at: [0, 0.82, 0], az: 14, el: -14, m: 1.55 }, { at: [0, 0.84, 0], az: 7, el: -12, m: 1.22 }],
  cast: [{ who: "top", how: "line", clip: "Idle", expr: "smile", look: "cam" }],
  // end.winner has its beats at 0.56, 0.92 and 1.32 s: the cup is up on the first, the paper flies on the last
  beats: [{ t: 0.12, who: "top", clip: "Pose_Trophy", fade: 0.2, expr: "laugh" }, { t: 0.14, sound: "end.winner" }, { t: 0.7, kick: 0.6 }, { t: 1.3, confetti: 150 }],
  words: { who: "top", t: 0.5, low: true },
  ...extra,
});
const group = (len: number): Shot => ({
  id: "photo", len, fov: 22, blur: 0, photo: len - 1.35,
  cam: [{ at: [0, 0, 0], az: -4, el: 5, m: 0 }, { at: [0, 0, 0], az: 0, el: 5, m: 0 }],
  cast: [{ who: "all", how: "photo" }],
  beats: [{ t: len - 1.35, sound: "ui.press" }],
});

export const FILMS: Record<StoryId, readonly Shot[]> = {
  /** nothing out of the ordinary: a held breath with the winner's back to us */
  classic: [
    march(2.7),
    third(2.6),
    second(2.6),
    {
      id: "breath", len: 1.9, fov: 22, blur: 10, dark: 0.9,
      cam: [{ at: [0, 0.74, 0], az: 0, el: -3, m: 1.7 }, { at: [0, 0.78, 0], az: 0, el: -5, m: 1.3 }],
      cast: [{ who: "p1", h: Math.PI, clip: "Idle", expr: "neutral", shade: 1 }],
      beats: [{ t: 1.45, who: "p1", turn: 0 }],
    },
    face(2.3, 0.7, "worried"),
    hero(2.7),
    group(4.2),
  ],
  /** a hair apart: a duel, face against face */
  close: [
    march(2.3, 12),
    third(2.4),
    {
      id: "duel", len: 2.6, fov: 24, wide: 2.5, blur: 8, dark: 0.7, pre: 0.4,
      cam: [{ at: [0, 0.74, 0], az: 0, el: 2, m: 1.8 }, { at: [0, 0.82, 0], az: 0, el: 1, m: 1.42 }],
      cast: [{ who: "p2", x: -1.3, z: 0, h: Math.PI / 2, how: "walk", go: [-0.52, 0], speed: 0.85, expr: "neutral", shade: 1 }, { who: "p1", x: 1.3, z: 0, h: -Math.PI / 2, how: "walk", go: [0.52, 0], speed: 0.85, expr: "neutral", shade: 1 }],
      // half toward us, eyes on each other: a pure profile has no face
      beats: [{ t: 1.2, who: "p1", shade: 0, look: "p2", turn: -0.95 }, { t: 1.2, who: "p2", shade: 0, look: "p1", turn: 0.95 }],
      words: { t: 0.5, line: true, versus: true },
    },
    {
      id: "eyes2", len: 1.15, fov: 16, side: "left", blur: 18, dark: 0.3,
      cam: [{ at: [0, 0.78, 0], az: 12, el: 0, m: 0.68 }, { at: [0, 0.78, 0], az: 10, el: 0, m: 0.6 }],
      cast: [{ who: "p2", x: 0, h: 0.6, clip: "Idle", expr: "neutral", look: "cam" }],
    },
    {
      id: "eyes1", len: 1.15, fov: 16, side: "right", blur: 18, dark: 0.3,
      cam: [{ at: [0, 0.78, 0], az: -12, el: 0, m: 0.66 }, { at: [0, 0.78, 0], az: -10, el: 0, m: 0.58 }],
      cast: [{ who: "p1", x: 0, h: -0.6, clip: "Idle", expr: "neutral", look: "cam" }],
      beats: [{ t: 0.5, who: "p1", expr: "worried" }],
    },
    {
      id: "verdict", len: 2.5, fov: 22, wide: 2.3, side: "mid", blur: 8,
      cam: [{ at: [0, 0.72, 0], az: 8, el: 1, m: 1.75 }, { at: [0.12, 0.76, 0], az: 5, el: 0, m: 1.5 }],
      cast: [{ who: "p2", x: -0.5, h: 0.25, clip: "Idle", expr: "worried", look: "cam" }, { who: "p1", x: 0.5, h: -0.2, clip: "Idle", expr: "worried", look: "cam" }],
      beats: [
        { t: 0.55, who: "p1", expr: "surprised", clip: "Startled", fade: 0.1, sound: "end.place1", kick: 0.8 },
        { t: 0.7, who: "p2", expr: "surprised", look: "p1", turn: 0.7 },
        { t: 1.0, who: "p1", expr: "joy" },
        { t: 1.25, who: "p2", expr: "smile", clip: "Clap" },
      ],
    },
    hero(2.6, {
      wide: 2.7,
      cam: [{ at: [0.32, 0.82, 0], az: -4, el: -10, m: 1.55 }, { at: [0.32, 0.84, 0], az: -9, el: -9, m: 1.22 }],
      cast: [{ who: "top", how: "line", clip: "Idle", expr: "smile", look: "cam" }, { who: "p2", x: 0.98, z: -0.3, h: -0.45, clip: "Clap", expr: "laugh", look: "p1" }],
    }),
    group(4.2),
  ],
  /** from far down the table: the one who comes running */
  comeback: [
    march(2.2, 6, -6),
    third(2.3),
    second(2.3),
    {
      id: "run", len: 2.2, fov: 14, wide: 2.4, blur: 10, dark: 0.6, pre: 0.5,
      cam: [{ at: [-3.6, 0.62, -0.7], az: 62, el: 1, m: 2.2 }, { at: [-1.2, 0.72, -0.24], az: 52, el: -2, m: 1.6 }],
      cast: [{ who: "p1", x: -8.6, z: -1.7, how: "run", go: [0, 0], speed: 3.4, expr: "smile", shade: 1 }],
      beats: [{ t: 0.9, who: "p1", shade: 0, look: "cam" }],
      words: { t: 0.4, line: true },
    },
    face(2.6, 1, "worried", {
      cast: [{ who: "p1", clip: "Idle", expr: "worried", look: "ahead" }],
      cam: [{ at: [0, 0.78, 0], az: 12, el: 5, m: 1.2 }, { at: [0, 0.81, 0], az: 6, el: 1, m: 0.86 }],
    }),
    hero(2.6, { cam: [{ at: [0, 0.82, 0], az: -20, el: -15, m: 1.5 }, { at: [0, 0.84, 0], az: -11, el: -15, m: 1.2 }] }),
    group(4.2),
  ],
  /** far ahead of everybody: the class makes way */
  runaway: [
    march(2.2),
    third(2.4),
    second(2.4),
    {
      id: "aisle", len: 3, fov: 15, wide: 2.6, blur: 5, pre: 0.6,
      cam: [{ at: [0, 0.7, -0.6], az: -6, el: 4, m: 2.4 }, { at: [0, 0.74, 0.9], az: -2, el: 1, m: 1.6 }],
      cast: [{ who: "rest", how: "aisle" }, { who: "p1", x: 0, z: -2.9, how: "walk", go: [0, 1.4], speed: 1.15, expr: "smug", look: "cam" }],
      words: { t: 0.7, line: true },
    },
    face(2, 0.55, "smug", { cam: [{ at: [0, 0.8, 0], az: 14, el: -4, m: 1.05 }, { at: [0, 0.82, 0], az: 9, el: -5, m: 0.86 }], side: "right" }),
    hero(2.6),
    group(4.2),
  ],
  /** a team or a side of the rope wins: a wedge, a ride along the faces, one cup for all */
  team: [
    march(2.3),
    { ...third(2.4), wide: 2.6 },
    { ...second(2.4), wide: 2.75, cam: [{ at: [0, 0.7, 0], az: 24, el: -7, m: 1.7 }, { at: [0, 0.76, 0], az: 17, el: -9, m: 1.38 }] },
    {
      id: "wedge", len: 2.8, fov: 20, wide: 2.3, blur: 8, dark: 0.8, pre: 0.6,
      cam: [{ at: [0, 0.68, -0.6], az: -8, el: -3, m: 2 }, { at: [0, 0.74, 0.5], az: -4, el: -5, m: 1.5 }],
      cast: [{ who: "p1", z: -2.4, how: "wedge", go: [0, 0.6], speed: 1.15, expr: "smile", look: "cam", shade: 1 }],
      beats: [{ t: 1.3, who: "p1", shade: 0, sound: "end.place1", kick: 0.8 }, { t: 1.45, who: "p1", expr: "joy" }],
      words: { who: "p1", t: 1.3, low: true },
    },
    {
      id: "faces", len: 2.3, fov: 18, wide: 2.15, blur: 14,
      cam: [{ at: [-0.12, 0.84, 0], az: -24, el: 0, m: 1.25 }, { at: [0.12, 0.86, 0], az: 16, el: 0, m: 1.2 }],
      cast: [{ who: "p1", how: "line", clip: "Clap", expr: "laugh", look: "cam" }],
      beats: [{ t: 0.6, who: "p1", expr: "joy" }],
    },
    hero(2.8),
    group(4.2),
  ],
};

/** The shots that can be played with these people. */
export function cutFor(id: StoryId, acts: number): Shot[] {
  const has = (w: Who | undefined) => !w || !/^p\d$/.test(w) || Number(w[1]) <= acts;
  return FILMS[id].filter((s) => s.cast.every((a) => has(a.who)));
}
