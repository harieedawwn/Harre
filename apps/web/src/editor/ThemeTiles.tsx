import { THEME_COLORS, THEME_GROUNDS, type Theme } from "@harre/core";
import { t } from "../text/t";
import s from "./editor.module.css";

/** Colour and ground as small live tiles: each colour on the chosen ground, each ground in the chosen colour. No names: the picture says it. */
export function ThemeTiles({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  return (
    <>
      <div className={s.swatches} role="group" aria-label={t("editor.color")}>
        {THEME_COLORS.map((c, n) => <button key={c} type="button" className="gr" data-color={c} data-ground={theme.ground} aria-pressed={theme.color === c} aria-label={`${t("editor.color")} ${n + 1}`} onClick={() => onChange({ ...theme, color: c })} />)}
      </div>
      <div className={s.swatches} data-wide role="group" aria-label={t("editor.ground")}>
        {THEME_GROUNDS.map((g, n) => <button key={g} type="button" className="gr" data-color={theme.color} data-ground={g} aria-pressed={theme.ground === g} aria-label={`${t("editor.ground")} ${n + 1}`} onClick={() => onChange({ ...theme, ground: g })} />)}
      </div>
    </>
  );
}
