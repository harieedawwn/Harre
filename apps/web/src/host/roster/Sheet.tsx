/**
 * "Cho vào trận": who plays, which game, which quiz, which teams. Opened from the caught list of hide-and-seek and from a
 * split (whose teams come along). The room, its phones and its names stay; everybody else watches.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dealInto, evenSizes, missingPlayers, rebalance, resizeTeam, seededRng, smallestTeam, TEAM_MAX, TEAM_MIN, teamSizes } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { library } from "../home/library";
import { CHOICE, type ModeId } from "../modes";
import { TeamGrid } from "../team/TeamGrid";
import { sideName } from "../tug/state";
import s from "./roster.module.css";

export interface Pickable { id: string; name: string; avatar?: string; typed?: boolean; connected?: boolean }
/** the same room goes on with this game (App.next) */
export type PickGame = (mode: ModeId, quizId: string | undefined, pick: { roster: string[]; teams?: number[]; settings?: Record<string, unknown> }) => void;

const seed = () => Math.floor(Math.random() * 2 ** 31);
const teamName = (i: number) => t("team.name", { n: i + 1 });
type TeamOf = Record<string, number>;

export default function Sheet({ people, teams: given, quizId, onGame, close }: { people: Pickable[]; teams?: TeamOf; quizId: string; onGame: PickGame; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  const [on, setOn] = useState(() => new Set(people.map((p) => p.id)));
  const [mode, setMode] = useState<ModeId>("team");
  const [quiz, setQuiz] = useState(quizId);
  const quizzes = useMemo(library, []);
  const chosen = people.filter((p) => on.has(p.id));
  const phones = chosen.filter((p) => !p.typed).length;

  // ---------- teams: the same rules as in the lobby (core/teams.ts)
  const deal = (ids: ReadonlySet<string>, sizes: number[]): TeamOf => {
    const list = people.filter((p) => ids.has(p.id));
    return dealInto(list.filter((p) => !p.typed).map((p) => p.id), list.filter((p) => p.typed).map((p) => p.id), sizes, seed());
  };
  const even = (n: number, count: number) => evenSizes(n, count, seededRng(seed()));
  const [count, setCount] = useState(() => {
    const n = given ? Math.max(...Object.values(given)) + 1 : Math.round(people.length / 4);
    return Math.min(TEAM_MAX, Math.max(TEAM_MIN, n));
  });
  const [custom, setCustom] = useState(!!given);
  const [teamOf, setTeamOf] = useState<TeamOf>(() => given ?? deal(on, even(people.length, count)));
  const inTeams = mode === "team" || mode === "tug";
  const ids = chosen.map((p) => p.id);
  const redeal = (n: number) => { setCount(n); setCustom(false); setTeamOf(deal(on, even(on.size, n))); };
  const edit = (f: (of: TeamOf) => void, own = true) => { const of = { ...teamOf }; f(of); setTeamOf(of); setCustom(own); };

  const tick = (list: Pickable[], yes: boolean) => {
    const next = new Set(on), of = { ...teamOf };
    for (const p of list) {
      if (yes === next.has(p.id)) continue;
      if (yes) { of[p.id] = smallestTeam(teamSizes(of, [...next], count), Math.random); next.add(p.id); }
      else { next.delete(p.id); delete of[p.id]; }
    }
    if (!custom) rebalance(of, people.filter((p) => next.has(p.id)).map((p) => p.id), count);
    setOn(next);
    setTeamOf(of);
  };
  const choose = (m: ModeId) => {
    setMode(m);
    if (m === "tug" && count !== 2) redeal(2);
  };

  const missing = missingPlayers(mode, phones);
  const silent = inTeams ? 0 : chosen.length - phones;
  const go = () => {
    const quizTo = quiz === quizId ? undefined : quiz;
    onGame(mode, quizTo, { roster: ids, ...(inTeams ? { teams: ids.map((id) => teamOf[id] ?? 0), settings: { count } } : {}) });
    close();
  };
  // outside the screen it was opened from: the yard switches off presses and restyles buttons for everything in it
  return createPortal(
    <dialog ref={ref} className={s.dialog} data-panel aria-label={t("roster.go")} onClose={close} onClick={(e) => e.target === ref.current && close()}>
      <div className={s.sheet}>
        <section>
          <header><h2>{t("roster.title")}</h2><span>{t("roster.count", { n: chosen.length })}</span>
            <button type="button" className={s.link} onClick={() => tick(people, chosen.length < people.length)}>{t(chosen.length < people.length ? "roster.all" : "roster.none")}</button>
          </header>
          <ul className={s.people}>
            {people.map((p) => (
              <li key={p.id} data-offline={p.connected === false || undefined}>
                <label><input type="checkbox" checked={on.has(p.id)} onChange={(e) => tick([p], e.target.checked)} /><Avatar id={p.id} code={p.avatar} bust className={s.face} /><span>{p.name}</span></label>
              </li>
            ))}
          </ul>
        </section>
        <section className={s.game}>
          <fieldset><legend>{t("roster.mode")}</legend>
            {CHOICE.filter((m) => m.group === "quiz").map((m) => (
              <label key={m.id}><input type="radio" name="roster-mode" checked={mode === m.id} onChange={() => choose(m.id)} /><span>{t(`mode.${m.id}.name`)}</span></label>
            ))}
          </fieldset>
          <label className={s.quiz}><span>{t("roster.quiz")}</span>
            <select value={quiz} onChange={(e) => setQuiz(e.target.value)}>
              {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
              <option value="">{t("home.sample")}</option>
              {quizId && !quizzes.some((q) => q.id === quizId) && <option value={quizId}>{quizId}</option>}
            </select>
          </label>
        </section>
        {inTeams && (
          <section>
            <header><h2>{t("roster.teams")}</h2>
              {mode === "team" && <label className={s.count}><span>{t("team.count")}</span><select value={count} onChange={(e) => redeal(Number(e.target.value))}>{[2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>}
              <button type="button" onClick={() => edit((of) => rebalance(of, ids, count), false)}>{t("team.even")}</button>
              <button type="button" onClick={() => setTeamOf(deal(on, custom ? teamSizes(teamOf, ids, count) : even(ids.length, count)))}>{t("team.reshuffle")}</button>
            </header>
            <TeamGrid sheet name={mode === "tug" ? sideName : teamName} teams={Array.from({ length: count }, (_, index) => ({ index, members: chosen.filter((p) => teamOf[p.id] === index) }))}
              onSize={(team, by) => edit((of) => void resizeTeam(of, ids, count, team, by))} onMove={(id, team) => edit((of) => void (of[id] = team))} />
          </section>
        )}
      </div>
      <footer className={s.foot}>
        <button type="button" className={s.go} onClick={go} disabled={missing > 0}>{t("roster.start")}</button>
        <button type="button" className={s.no} onClick={close}>{t("picker.close")}</button>
        <p role="status">{missing > 0 ? t("lobby.missing", { n: missing }) : silent > 0 ? t("roster.noPhone", { n: silent }) : ""}</p>
      </footer>
    </dialog>,
    document.body,
  );
}
