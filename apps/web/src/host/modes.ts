/** Host mode registry (docs/spec/modes.md#Registry): home, the mode chooser and routing read from here. One line per mode. */
import type { ComponentType } from "react";
import { modes as core, type AnyHostView } from "@harre/core";
import type { PickGame } from "./roster/Sheet";

/** Props every mode screen gets. `now` is the server-corrected clock; `onNew` leaves the room. */
export interface ModeScreenProps { v: any; cmd: (c: object) => void; now: () => number; onNew: () => void; /** the room's quiz ("" = the built-in one) */ quizId: string; /** the same room goes on with a game for the people picked here */ onGame: PickGame; /** the hall: choose what comes next */ onNext: () => void; /** after a game: the same again, another mode, another quiz, keep the selection */ onAgain: () => void; onMode: () => void; onQuiz: () => void; onKeep?: () => void }
export interface ModeDef {
  /** names and descriptions: `mode.<id>.name` / `mode.<id>.desc` in vi.json */
  id: "classic" | "team" | "tug" | "race" | "cup" | "tea" | "picker" | "poll" | "wall" | "split" | "hall";
  group: "quiz" | "tool";
  needsQuiz: boolean;
  /** quiz modes: on which page of the chooser (home/Posters.tsx); the five everybody knows are page 1 */
  page?: 2;
  /** not finished yet: only the test page /thu offers it */
  hidden?: boolean;
  /** screen that takes over the whole stage; without it the mode runs in the shared question flow (App.tsx Game) */
  load?: () => Promise<{ default: ComponentType<any> }>;
}
export type ModeId = ModeDef["id"];

const ALL: ModeDef[] = [
  { id: "classic", group: "quiz", needsQuiz: true },
  { id: "team", group: "quiz", needsQuiz: true },
  { id: "tug", group: "quiz", needsQuiz: true },
  { id: "race", group: "quiz", needsQuiz: true },
  { id: "cup", group: "quiz", needsQuiz: true, load: () => import("./cup/Cup") },
  { id: "tea", group: "quiz", needsQuiz: true, page: 2, load: () => import("./tea/Tea") },
  { id: "hall", group: "tool", needsQuiz: false, load: () => import("./hall/Hall") },
  { id: "picker", group: "tool", needsQuiz: false, load: () => import("./picker/Picker") },
  { id: "poll", group: "tool", needsQuiz: false, load: () => import("./poll/Poll") },
  { id: "wall", group: "tool", needsQuiz: false, load: () => import("./wall/Wall") },
  { id: "split", group: "tool", needsQuiz: false, load: () => import("./split/Split") },
];
/** Modes whose core entry doesn't exist yet stay hidden. */
export const MODES = ALL.filter((m) => m.id in core);
/** what the host may choose from */
export const CHOICE = MODES.filter((m) => !m.hidden);
export const modeOf = (id: string) => MODES.find((m) => m.id === id);
export const viewMode = (v: AnyHostView): ModeId => ("mode" in v ? (v.mode as ModeId) : "classic");
