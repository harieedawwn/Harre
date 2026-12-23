/** What tug, race and cup add to the shared phone screens. One line per mode and slot; App.tsx only names the slots. */
import type { AnyPlayerView, CupPlayerView, PlayerView, RacePlayerView, TugPlayerView } from "@harre/core";
import { CupChip, CupLine, CupPick, picking } from "./cup/Cup";
import { RaceLine } from "./race/Race";
import { TugChip, TugLine } from "./tug/Tug";

type V = PlayerView | AnyPlayerView;
const modeOf = (v: V) => ("mode" in v ? v.mode : "classic");

/** header, beside the counter */
export function ModeChip({ view }: { view: V }) {
  if (modeOf(view) === "tug") return <TugChip view={view as TugPlayerView} />;
  if (modeOf(view) === "cup" && view.phase !== "lobby") return <CupChip view={view as CupPlayerView} />;
  return null;
}
/** lobby, own result and end screens */
export function ModeLine({ view }: { view: V }) {
  if (modeOf(view) === "tug") return <TugLine view={view as TugPlayerView} />;
  if (modeOf(view) === "race" && view.phase !== "lobby") return <RaceLine view={view as RacePlayerView} />;
  if (modeOf(view) === "cup") return <CupLine view={view as CupPlayerView} />;
  return null;
}
/** a screen that replaces the shared one for now, or null */
export function modeScreen(view: V, send: (m: object) => void) {
  if (modeOf(view) === "cup" && picking(view as CupPlayerView)) return <CupPick view={view as CupPlayerView} send={send} />;
  return null;
}
/** cup with `losers: "out"`: no pads for people who only watch */
export const onlyWatches = (view: V) => modeOf(view) === "cup" && (view as CupPlayerView).status === "out";
