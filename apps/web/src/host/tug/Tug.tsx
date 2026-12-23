/** Kéo co on the projector: the rope after every question and at the end. The lobby is the team lobby with two sides. */
import { useMemo, useRef } from "react";
import type { TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { Live, use3D } from "../live/Live";
import { shortNames } from "../names";
import { Rope } from "./Rope";
import { ropeState } from "./state";
import s from "./tug.module.css";

export function TugBoard({ v, settled }: { v: TugHostView; settled?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [three, onReady] = use3D();
  const r = ropeState(v);
  const scene = useMemo(() => ({ ...r, code: (id: string) => v.players.find((p) => p.id === id)?.avatar ?? "", settled }), [r.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useRefit(root, () => {
    root.current?.querySelectorAll<HTMLElement>("[data-list]").forEach((el) => { el.style.visibility = fitText(el, el.clientHeight, 28, 22) && el.scrollHeight > el.clientHeight + 1 ? "hidden" : ""; });
  }, [r.sides.map((x) => x.members.map((m) => m.name).join("|")).join("#")]);
  const called = useMemo(() => shortNames(r.sides.flatMap((x) => x.members)), [r.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = r.winner === null ? t("mode.tug.name") : r.winner === "draw" ? t("tug.draw") : t("tug.win", { team: r.sides[r.winner].name });
  return (
    <>
    {three && <Live kind="tug" state={scene} area="[data-pitch]" flat={null} onReady={onReady} />}
    <Stage fluid bg={!three}>
      <div ref={root} className={s.root} data-3d={three || undefined} data-no-clip>
        <h1 className={s.title} data-team={r.winner ?? undefined}>{title}</h1>
        {r.sides.map((x, i) => (
          <section key={i} className={s.panel} data-team={i}>
            <h2>{x.name}</h2>
            <p className={s.delta}>{r.winner === null && x.delta > 0 ? t("you.points", { points: x.delta }) : ""}</p>
          </section>
        ))}
        {three ? <div data-pitch className={s.pitch} data-testid="rope" data-pos={Math.round(r.to)} data-winner={r.winner ?? undefined} /> : <Rope r={r} />}
        {r.sides.map((x, i) => (
          <p key={i} className={s.members} data-team={i} data-list data-fit>{x.members.length ? x.members.map((m) => called.get(m.id)).join(", ") : t("team.empty")}</p>
        ))}
      </div>
    </Stage>
    </>
  );
}
