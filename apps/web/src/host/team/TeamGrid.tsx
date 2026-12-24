/**
 * The teams side by side, in the lobby (projector canvas) and in the sheet "Cho vào trận" (`sheet`, screen pixels).
 * A portrait goes to another team by dragging it, or by pressing it and then the team: mouse, finger and keyboard.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { teamColorVar } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import s from "./team.module.css";

export interface GridTeam { index: number; members: { id: string; name: string; avatar?: string; connected?: boolean }[] }
interface Props {
  teams: GridTeam[];
  name: (i: number) => string;
  onSize?: (team: number, by: 1 | -1) => void;
  onMove?: (id: string, team: number) => void;
  gridRef?: RefObject<HTMLDivElement | null>;
  sheet?: boolean;
}
/** this far is a drag, less is a press */
const SLOP = 8;

export function TeamGrid({ teams, name, onSize, onMove, gridRef, sheet }: Props) {
  const own = useRef<HTMLDivElement>(null);
  const root = gridRef ?? own;
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const dragged = useRef(false);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const at = teams.find((x) => x.members.some((m) => m.id === held))?.index;
  const move = (id: string, team: number) => { if (teams.find((x) => x.members.some((m) => m.id === id))?.index !== team) onMove?.(id, team); setHeld(null); };

  const down = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    dragged.current = false;
    if (e.button !== 0 || (sheet && e.pointerType === "touch")) return; // in the sheet a finger scrolls; it presses to move
    const chip = e.currentTarget, x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
    let ghost: HTMLElement | null = null;
    const under = (ev: globalThis.PointerEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-team]");
      return el && root.current?.contains(el) ? Number(el.dataset.team) : null;
    };
    const go = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pid) return;
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < SLOP) return;
        const r = chip.getBoundingClientRect();
        ghost = chip.cloneNode(true) as HTMLElement;
        // a canvas is copied without its picture
        const from = chip.querySelector("canvas"), to = ghost.querySelector("canvas");
        if (from && to) to.getContext("2d")?.drawImage(from, 0, 0);
        ghost.className = s.ghost!;
        ghost.setAttribute("aria-hidden", "true");
        Object.assign(ghost.style, { left: `${r.left - x0}px`, top: `${r.top - y0}px`, height: `${r.height}px`, fontSize: `${(parseFloat(getComputedStyle(chip).fontSize) * r.height) / chip.offsetHeight}px` });
        (chip.closest("dialog") ?? document.body).append(ghost);
        dragged.current = true;
        setHeld(null);
      }
      ghost.style.transform = `translate(${ev.clientX}px,${ev.clientY}px)`;
      setOver(under(ev));
    };
    const end = (ev?: globalThis.PointerEvent) => {
      if (ev && ev.pointerId !== pid) return;
      stop.current = () => {};
      removeEventListener("pointermove", go);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      ghost?.remove();
      setOver(null);
      setTimeout(() => { dragged.current = false; }); // the click that may follow a drag comes before this
      const team = ghost && ev?.type === "pointerup" ? under(ev) : null;
      if (team !== null) move(id, team);
    };
    stop.current = end;
    addEventListener("pointermove", go);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  };

  const one = Math.max(...teams.map((x) => x.members.length)) <= 8;
  return (
    <div ref={root} className={s.grid} data-n={teams.length} data-sheet={sheet || undefined} data-panel={onMove ? "" : undefined} style={{ "--n": teams.length } as CSSProperties} data-no-clip
      onKeyDown={(e) => { if (e.key === "Escape" && held) { e.preventDefault(); e.stopPropagation(); setHeld(null); } }}>
      {teams.map((x) => (
        <section key={x.index} className={s.team} style={{ "--tc": teamColorVar(x.index) } as CSSProperties} data-team={x.index} data-over={over === x.index || undefined}>
          <h2 className={s.tname}><span>{name(x.index)}</span>
            {onSize ? (
              <span className={s.size}>
                <button type="button" aria-label={t("team.less", { team: name(x.index) })} disabled={x.members.length < 2} onClick={() => onSize(x.index, -1)}><i /></button>
                <b data-testid="team-size">{x.members.length}</b>
                <button type="button" aria-label={t("team.more", { team: name(x.index) })} disabled={!teams.some((y) => y !== x && y.members.length > 1)} onClick={() => onSize(x.index, 1)}><i /><i /></button>
              </span>
            ) : <small>{x.members.length}</small>}
          </h2>
          <div className={s.body}>
            <ul className={s.list} data-list data-fit data-one={one || undefined}>
              {x.members.length === 0 && <li className={s.none}>{t("team.empty")}</li>}
              {x.members.map((m) => {
                const body = <><Avatar id={m.id} code={m.avatar} bust className={s.chipFig} /><span>{m.name}</span></>;
                return (
                  <li key={m.id} data-offline={m.connected === false || undefined}>
                    {onMove ? <button type="button" className={s.chip} data-id={m.id} aria-pressed={held === m.id} onPointerDown={(e) => down(e, m.id)} onClick={() => { if (!dragged.current) setHeld(held === m.id ? null : m.id); }}>{body}</button>
                      : <span className={s.chip}>{body}</span>}
                  </li>
                );
              })}
            </ul>
            {held && at !== x.index && <button type="button" className={s.here} onClick={() => move(held, x.index)}>{t("team.moveHere")}</button>}
          </div>
        </section>
      ))}
    </div>
  );
}
