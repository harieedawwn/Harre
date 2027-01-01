/** Pictures rendered from the models of the shop (tools/3d/tea/pics.mjs): 48 cups on one sheet, 11 ingredients on another. */
import type { Drink } from "@harre/core/modes/tea/rules.js";
import s from "./station.module.css";

export const CupPic = ({ r }: { r: Drink }) => <i className={s.cupPic} style={{ backgroundPosition: `${((r.top * 3 + r.cov) / 11) * 100}% ${(r.tea / 3) * 100}%` }} data-cup={`${r.tea}${r.top}${r.cov}`} />;
export const IngPic = ({ i }: { i: number }) => <i className={s.ingPic} style={{ backgroundPosition: `${(i / 10) * 100}% 0` }} />;
