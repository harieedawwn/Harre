/** Phone bits for Kéo co outside the match: own side, and the end. */
import { lazy, Suspense } from "react";
import type { TugPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import ts from "../team/team.module.css";

const End = lazy(() => import("./End"));
export const side = (i: number) => t(i === 0 ? "tug.left" : "tug.right");

export function TugChip({ view }: { view: TugPlayerView }) {
  return view.team === null ? <span /> : <span className={ts.chip} style={{ ["--tc" as string]: `var(--c${view.team + 1})` }} data-team={view.team} data-testid="team">{side(view.team)}</span>;
}
export function TugLine({ view }: { view: TugPlayerView }) {
  if (view.phase === "lobby") return view.team === null ? null : <p className={ps.big} data-testid="tug-side">{t("tug.phoneSide", { team: side(view.team) })}</p>;
  return <Suspense fallback={null}><End view={view} /></Suspense>;
}
