/** Phone for hide-and-seek: choose a spot or sit out; then look up. No animation beyond the shared press/crossfade. */
import { useEffect, useState } from "react";
import type { PickerPlayerView } from "@harre/core";
import { t } from "../../text/t";
import ps from "../play.module.css";
import s from "./picker.module.css";

export function PickerPlay({ view, send }: { view: PickerPlayerView; send: (m: object) => void }) {
  // optimistic choice until the server's view confirms it
  const [mine, setMine] = useState(view.mine);
  useEffect(() => setMine(view.mine), [view.mine, view.round]);
  // the pictures of the real spots are one small sheet per map, fetched while waiting in the lobby
  const sheet = `/3d/map/${view.map}-spots.webp`;
  useEffect(() => void (new Image().src = sheet), [sheet]);
  const choose = (spot: number | null) => {
    setMine(spot === null ? "out" : spot);
    send({ t: "hide", spot });
  };
  const center = (text: string, extra?: React.ReactNode) => (
    <div className={ps.mid}>
      <p className={ps.big}>{text}</p>
      {extra}
    </div>
  );
  const mineText = typeof mine === "number" ? t("picker.phoneHiddenAt", { n: mine + 1 }) : mine === "out" ? t("picker.phoneOut") : null;

  if (view.phase === "lobby") return center(t("lobby.phoneWaiting"));
  if (view.phase === "ended" && !view.result) return center(t("podium.phoneEnded"));
  if (!view.inRound) return center(t("picker.phoneNextRound"));
  if (view.phase === "hiding")
    return (
      <>
        <header className={ps.top}>
          <span className={s.status} data-testid="status">{mineText ?? t("picker.phoneChoose")}</span>
        </header>
        <div className={s.grid} data-n={view.spots}>
          {Array.from({ length: view.spots }, (_, i) => (
            <button
              key={i}
              className={s.spot}
              data-spot={i}
              data-me={mine === i || undefined}
              data-dim={(mine !== null && mine !== i) || undefined}
              style={{ ["--cc" as string]: `var(--c${(i % 4) + 1})` }}
              aria-label={t("picker.spotLabel", { n: i + 1 })}
              aria-pressed={mine === i}
              onClick={() => choose(i)}
            >
              <i className={s.pic} style={{ backgroundImage: `url(${sheet})`, backgroundPosition: `${(i % 4) * (100 / 3)}% ${Math.floor(i / 4) * 50}%` }} />
              <b className={s.num}>{i + 1}</b>
            </button>
          ))}
        </div>
        <button className={s.out} data-me={mine === "out" || undefined} aria-pressed={mine === "out"} onClick={() => choose(null)}>
          {t("picker.phoneSitOut")}
        </button>
      </>
    );
  if (view.phase === "seeking") return center(t("picker.phoneLookUp"), mineText && <p className={ps.sub}>{mineText}</p>);
  // caught (or ended right after a round)
  if (view.result === "caught")
    return (
      <div className={`${ps.mid} ${s.caught}`} data-testid="result">
        <p className={ps.big}>{t("picker.phoneCaught")}</p>
      </div>
    );
  return center(view.result === "safe" ? t("picker.phoneSafe") : t("picker.phoneOut"));
}
