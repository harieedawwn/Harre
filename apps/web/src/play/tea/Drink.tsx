/** A drink, and each of the eleven things it is made of, as pictures rendered from the models of the shop (tools/3d/tea/pics.mjs). */
import type { CSSProperties } from "react";
import { t } from "../../text/t";
import s from "./pics.module.css";

const at = (x: number, y: number): CSSProperties => ({ backgroundPosition: `${x * 100}% ${y * 100}%` });
const Thing = ({ i }: { i: number }) => <i className={s.item} style={at(i / 10, 0)} data-cover={i > 7 || undefined} />;

/** `tea` alone is a cup that has only been poured; without it there is an empty cup */
export function Drink({ tea, top, cov, className, label }: { tea?: number | null; top?: number | null; cov?: number | null; className?: string; label?: string }) {
  const name = label ?? [tea, top == null ? null : top + 4, cov == null ? null : cov + 8].flatMap((i) => (i == null ? [] : [t(`tea.item.${i as 0}`)])).join(", ");
  const whole = tea != null && top != null && cov != null;
  return (
    <span className={`${s.pic} ${className ?? ""}`} role="img" aria-label={name}>
      {whole ? <i className={s.cup} style={at((top * 3 + cov) / 11, tea / 3)} /> : tea == null ? <i className={s.stage} style={at(0, 1)} /> : <i className={s.stage} style={at(top == null ? 0 : (top + 1) / 4, tea / 4)} />}
      {!whole && tea == null && top != null && <Thing i={top + 4} />}
      {!whole && cov != null && <Thing i={cov + 8} />}
    </span>
  );
}
/** one of the eleven things in the tanks */
export const Item = ({ i, className }: { i: number; className?: string }) => <span className={`${s.pic} ${className ?? ""}`} aria-hidden="true"><Thing i={i} /></span>;
