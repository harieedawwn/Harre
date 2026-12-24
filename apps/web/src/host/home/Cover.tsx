/** Cover of a quiz: its own colour and ground with a model or two in front (docs/DESIGN.md). */
import type { ReactNode } from "react";
import type { Theme } from "@harre/core";
import { Model, hash, LOOKS, type Look } from "../../ui/Avatar";
import type { ModeId } from "../modes";
import s from "./home.module.css";

/** what the mode is, in one picture (tools/3d/covers.mjs): upright for the chooser, wide for the class tools */
export const ModePic = ({ id }: { id: ModeId }) => <img src={`/3d/cut/mode-${id}.webp`} alt="" draggable={false} decoding="async" />;
/** two different models, always the same ones for a quiz */
export const looksOf = (id: string): [Look, Look] => {
  const h = hash(`cover:${id}`), a = h % LOOKS.length;
  return [LOOKS[a]!, LOOKS[(a + 1 + ((h >>> 8) % (LOOKS.length - 1))) % LOOKS.length]!];
};
export const themeAttrs = (x: Theme) => ({ "data-color": x.color, "data-ground": x.ground });

export function Cover({ id, theme, two, className = "", children }: { id: string; theme: Theme; two?: boolean; className?: string; children?: ReactNode }) {
  const [a, b] = looksOf(id);
  return (
    <div className={`gr ${s.cv} ${className}`} {...themeAttrs(theme)}>
      {two && <Model look={b} className={`${s.av} ${s.av2}`} />}
      <Model look={a} className={s.av} />
      {children}
    </div>
  );
}
