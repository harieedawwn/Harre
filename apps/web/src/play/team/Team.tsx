/** Phone bits for team battle: the team chip (name + colour) and the per-team-device picker. */
import type { TeamPlayerView, TugPlayerView } from "@harre/core";

/** same slots as core teamColorVar; not imported so the phone bundle stays free of zod */
const teamColorVar = (i: number) => `var(--c${(i % 6) + 1})`;
import { t } from "../../text/t";
import ps from "../play.module.css";
import s from "./team.module.css";

export const teamName = (i: number) => t("team.name", { n: i + 1 });

export function TeamChip({ team }: { team: number | null }) {
  if (team === null) return <span />;
  return (
    <span className={s.chip} style={{ ["--tc" as string]: teamColorVar(team) }} data-team={team} data-testid="team">
      {teamName(team)}
    </span>
  );
}

/** Per-team device, lobby: choose the team this phone plays for. */
export function TeamPick({ view, send, taken }: { view: TeamPlayerView | TugPlayerView; send: (m: object) => void; taken: boolean }) {
  return (
    <div className={ps.mid}>
      <p className={ps.big}>{t("team.pick")}</p>
      <div className={s.picks}>
        {Array.from({ length: view.cfg.count }, (_, i) => {
          const off = view.taken.includes(i) && !view.cfg.allowSecond;
          return (
            <button key={i} className={s.pick} data-team={i} disabled={off} style={{ ["--tc" as string]: teamColorVar(i) }} onClick={() => send({ t: "pickTeam", team: i })}>
              {view.mode === "tug" ? t(i === 0 ? "tug.left" : "tug.right") : teamName(i)}
            </button>
          );
        })}
      </div>
      {taken && <p role="alert" className={ps.err}>{t("team.taken")}</p>}
    </div>
  );
}

/** Lobby: the team this phone belongs to, big, in its colour. */
export function TeamBadge({ team }: { team: number }) {
  return (
    <div className={s.badge} data-team={team} style={{ ["--tc" as string]: teamColorVar(team) }} data-testid="team">
      <span>{t("team.phoneYours")}</span>
      <b>{teamName(team)}</b>
    </div>
  );
}

/** Lobby with "Cho học sinh tự đổi đội": one tap changes the team while it has places nobody has chosen. */
export function TeamSwap({ view, send, taken }: { view: TeamPlayerView | TugPlayerView; send: (m: object) => void; taken: boolean }) {
  const free = view.free ?? [];
  return (
    <div className={s.swap} data-n={free.length} role="group" aria-label={t("team.phoneYours")} data-testid="team-swap">
      {free.map((n, i) => (
        <button key={i} type="button" className={s.pick} data-team={i} aria-pressed={view.team === i} disabled={view.team !== i && n < 1} style={{ ["--tc" as string]: teamColorVar(i) }} onClick={() => send({ t: "pickTeam", team: i })}>
          <b>{view.mode === "tug" ? t(i === 0 ? "tug.left" : "tug.right") : teamName(i)}</b>
          <small>{view.team === i ? t("team.phoneYours") : n < 1 ? t("team.phoneFull") : t("team.phoneFree", { n })}</small>
        </button>
      ))}
      {taken && <p role="alert" className={ps.err}>{t("team.full")}</p>}
    </div>
  );
}
