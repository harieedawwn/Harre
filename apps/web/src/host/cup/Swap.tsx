/** Somebody else fights instead: first who rests (only duels that have not begun), then who comes in. */
import { useEffect, useState } from "react";
import type { CupHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Icon } from "../../ui/Icon";
import { sides } from "./clock";
import s from "./cup.module.css";

export function Swap({ v, cmd, close }: { v: CupHostView; cmd: (c: object) => void; close: () => void }) {
  const [out, setOut] = useState<string | null>(v.absent[0] ?? null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [close]);
  const r = v.rounds[v.rounds.length - 1]!, ahead = r.matches.slice(v.cur).flatMap((m) => sides(m)), busy = new Set(r.matches.flatMap((m) => sides(m).map((x) => x.id)));
  const free = v.players.filter((p) => p.connected && !busy.has(p.id)), who = ahead.find((x) => x.id === out);
  const list = who ? free : ahead;
  return (
    <div className={s.sheet} data-panel role="dialog" aria-label={t("cup.swap")}>
      <header><h2>{who ? t("cup.swapIn", { name: who.name }) : t("cup.swapOut")}</h2><button type="button" onClick={close} aria-label={t("host.menuClose")}><Icon n="close" size={24} /></button></header>
      {list.length ? (
        <ul>
          {list.map((p) => (
            <li key={p.id}><button type="button" onClick={() => { if (!who) return setOut(p.id); cmd({ t: "cupSwap", out: who.id, in: p.id }); close(); }}><Avatar id={p.id} bust className={s.sheetFace} /><span>{p.name}</span></button></li>
          ))}
        </ul>
      ) : <p>{t("cup.swapNone")}</p>}
    </div>
  );
}
