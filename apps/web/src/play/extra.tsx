/** What tug and race add to the shared phone screens. One line per mode and slot; App.tsx only names the slots. */
import type { AnyPlayerView, PlayerView, RacePlayerView, TugPlayerView } from "@harre/core";
import { RaceLine } from "./race/Race";
import { TugChip, TugLine } from "./tug/Tug";

type V = PlayerView | AnyPlayerView;
const modeOf = (v: V) => ("mode" in v ? v.mode : "classic");

/** header, beside the counter */
export function ModeChip({ view }: { view: V }) {
  if (modeOf(view) === "tug") return <TugChip view={view as TugPlayerView} />;
  return null;
}
/** lobby, own result and end screens */
export function ModeLine({ view }: { view: V }) {
  if (modeOf(view) === "tug") return <TugLine view={view as TugPlayerView} />;
  if (modeOf(view) === "race" && view.phase !== "lobby") return <RaceLine view={view as RacePlayerView} />;
  return null;
}
