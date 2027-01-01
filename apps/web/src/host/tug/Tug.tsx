/** Kéo co on the projector: one picture from "ready" to the winner. The lobby is the team lobby with two sides. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { tugLate, type TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { Live, use3D } from "../live/Live";
import { shortNames } from "../names";
import { cam } from "../race/shots";
import { Scene } from "../Screens";
import type { TugScene } from "../live/tug";
import { Rope } from "./Rope";
import { isHere, isLong, useRope } from "./state";
import s from "./tug.module.css";
export { Camera } from "../race/Camera";

const LIST_PX = 112;
/** ms from the first picture until the light opens (live/tug.ts, `tight`) */
const LIGHT = 2900;

export function TugStage({ v, now, end }: { v: TugHostView; now: () => number; end?: Pick<TugScene, "stop" | "onEnd"> }) {
  const root = useRef<HTMLDivElement>(null);
  const [three, onReady] = use3D();
  // in the dark of the entrance the people are the only thing to look at: the lists come with the light
  const [dark, setDark] = useState(three && v.phase === "intro"), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!dark) return;
    if (v.phase !== "intro" || !three) return setDark(false);
    if (!seen) return;
    const id = setTimeout(() => setDark(false), LIGHT);
    return () => clearTimeout(id);
  }, [dark, seen, three, v.phase]);
  const ready = useCallback((ok: boolean) => { onReady(ok); setSeen(ok); }, [onReady]);
  const r = useRope(v);
  const people = r.sides.map((x) => x.members.map((m) => m.id + m.name + (isHere(m) ? "" : "-")).join("|")).join("#");
  const looks = useRef(new Map<string, string>());
  looks.current = useMemo(() => new Map(v.players.map((p) => [p.id, p.avatar])), [v.players]);
  const clock = useRef({ v, now });
  clock.current = { v, now };
  const tense = useCallback(() => { const { v, now } = clock.current; return v.phase === "open" ? tugLate(v.minutes, v.closesAt - (v.pausedAt ?? now())) - 1 : 0; }, []);
  const scene = useMemo(() => ({ ...r, people, tense, code: (id: string) => looks.current.get(id) ?? "", ready: v.phase === "intro", ...end }), [r.pos, r.force[0], r.force[1], r.winner, people, end]); // eslint-disable-line react-hooks/exhaustive-deps
  useRefit(root, () => {
    root.current?.querySelectorAll<HTMLElement>("[data-list]").forEach((el) => { el.style.visibility = fitText(el, LIST_PX, 28, 22) && el.scrollHeight > LIST_PX + 1 ? "hidden" : ""; });
  }, [people]);
  const called = useMemo(() => shortNames(r.sides.flatMap((x) => x.members)), [people]); // eslint-disable-line react-hooks/exhaustive-deps
  // more than six on a side: the director's pictures. As in the scene, a match that has become one stays one
  const many = useRef(false);
  many.current ||= isLong(r.sides);
  const long = three && many.current;
  useSyncExternalStore((f) => cam.on(f), () => cam.version);
  const over = v.phase !== "intro" && v.phase !== "open";
  const title = !over ? (v.pausedAt !== null ? t("tug.paused") : v.phase === "intro" ? t("tug.ready") : "") : r.winner === null ? t("mode.tug.name") : r.winner === "draw" ? t("tug.draw") : t("tug.win", { team: r.sides[r.winner].name });
  return (
    <>
    {/* the quiz's ground stands until the scene covers it */}
    {three && <><Scene /><Live kind="tug" state={scene} area="[data-pitch]" flat={null} onReady={ready} /></>}
    <Stage fluid bg={!three}>
      <div ref={root} className={s.root} data-3d={three || undefined} data-dark={dark || undefined} data-long={long || undefined} data-fold={(long && !dark && cam.on3D && (over || cam.shot !== "whole")) || undefined} data-no-clip>
        <div className={s.top}>
          {title && <h1 className={s.title} data-team={r.winner ?? undefined}>{title}</h1>}
          {!over && <Clock v={v} now={now} />}
        </div>
        {r.sides.map((x, i) => <h2 key={i} className={s.name} data-team={i}>{x.name}</h2>)}
        {three ? <div data-pitch className={s.pitch} data-testid="rope" data-pos={Math.round(r.pos)} data-winner={r.winner ?? undefined} /> : <Rope r={r} />}
        {r.sides.map((x, i) => (
          <p key={i} className={s.members} data-team={i} data-list data-fit>{x.members.length ? x.members.map((m) => called.get(m.id)).join(", ") : t("team.empty")}</p>
        ))}
        {long && <Line pos={r.pos} />}
      </div>
    </Stage>
    </>
  );
}

/** where the flag is between the two teams, whatever the camera shows */
function Line({ pos }: { pos: number }) {
  return (
    <div className={s.line} role="img" aria-label={t("tug.flag")} data-testid="tug-line-host" data-lead={pos < 0 ? 0 : pos > 0 ? 1 : undefined} style={{ "--pos": pos / 100 } as CSSProperties}>
      <i className={s.won} /><i className={s.half} /><b className={s.mark} />
    </div>
  );
}

function Clock({ v, now }: { v: TugHostView; now: () => number }) {
  const [, tick] = useState(0);
  const left = v.phase === "intro" ? v.closesAt - v.openAt : v.pausedAt === null ? null : v.closesAt - v.pausedAt;
  useEffect(() => {
    if (left !== null) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [left]);
  const secs = Math.max(0, Math.ceil((left ?? v.closesAt - now()) / 1000));
  return <p className={s.clock} role="timer" aria-label={t("tug.clock")} data-low={(left === null && secs <= 10) || undefined} data-testid="tug-clock">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</p>;
}
