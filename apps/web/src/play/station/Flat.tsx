/** The same stations without 3D, for phones that cannot: the same pictures, the same desk, tap and hold instead of carrying. */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { TeaCup } from "@harre/core";
import { BAGS, TANK_FULL } from "@harre/core/modes/tea/rules.js";
import { CREAM_COLORS, TEA_COLORS } from "../../three/tea/shape";
import { t, type TextKey } from "../../text/t";
import type { Desk } from "./desk";
import { CupPic, IngPic } from "./pics";
import s from "./flat.module.css";

/** one thing a finger can take: `on` when it goes down, `off` when it leaves */
function Take({ act, i = 0, on, off, children, className = "", label, ...rest }: { act: string; i?: number; on: () => void; off?: () => void; children?: ReactNode; className?: string; label: string } & Record<`data-${string}`, unknown>) {
  return (
    <button type="button" className={`${s.take} ${className}`} data-act={act} data-i={i} aria-label={label} {...rest} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); on(); }} onPointerUp={off} onPointerCancel={off} onTouchEnd={(e) => e.preventDefault() /* no click: the question under the finger would take it */}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); on(); } }} onKeyUp={off}>{children}</button>
  );
}
const name = (i: number) => t(`tea.item.${i}` as TextKey);
const amount = (v: number, colour?: string) => ({ "--v": Math.max(0, Math.min(1, v / TANK_FULL)), ...(colour ? { "--c0": colour } : {}) }) as CSSProperties;
const TANK_COLOURS = [...TEA_COLORS.map((c) => c[1]), "#3a1a0c", "#ffcf57", "#d9f2f5", "#e8505a", ...CREAM_COLORS];

export default function Flat({ desk }: { desk: Desk }) {
  const [, draw] = useState(0), [chosen, choose] = useState<number | null>(null);
  useEffect(() => {
    desk.under = desk.above = true;
    let id = 0, last = performance.now(), shown = 0;
    const f = (now: number) => { id = requestAnimationFrame(f); const dt = Math.min(0.25, (now - last) / 1000); last = now; desk.tick(dt); if (now - shown > 45) { shown = now; draw((n) => n + 1); } };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [desk]);
  const shop = desk.shop(), m = desk.make, jam = desk.jammed() || undefined, cup = (c: TeaCup) => <CupPic r={c} />;
  if (desk.st === "kho") return (
    <div className={s.flat} data-st="kho">
      <div className={s.tanks}>{shop.tanks.map((v, i) => <Take key={i} act="tank" i={i} label={name(i)} on={() => desk.plug(i)} className={s.tank!} data-on={shop.plug === i || undefined} data-jam={shop.plug === i ? jam : undefined} data-v={v}><i className={s.fill} style={amount(v, TANK_COLOURS[i])} /><IngPic i={i} /></Take>)}
        <Take act="pump" label={t("station.pump")} on={() => void desk.pull()} className={s.pump!} data-on={desk.pumping || undefined} data-jam={jam} /></div>
    </div>
  );
  if (desk.st === "pha") return (
    <div className={s.flat} data-st="pha">
      <div className={s.row}>{[0, 1, 2, 3].map((i) => <Take key={i} act="tap" i={i} label={name(i)} on={() => void desk.pourOn(i)} off={() => desk.pourOff()} className={s.tank!} data-on={desk.pouring === i || undefined}><i className={s.fill} style={amount(desk.stock(i), TANK_COLOURS[i])} /><b>{desk.stock(i)}</b></Take>)}</div>
      <div className={s.desk}>
        <div className={s.tray}>{desk.cups("tray").map((c) => <span key={c.id}>{cup(c)}</span>)}</div>
        <div className={s.make} data-bad={m.bad !== null || undefined}>
          <i className={s.stage} style={{ backgroundPosition: "0 100%" }} />
          {m.tea !== null && <i className={s.stage} style={{ backgroundPosition: `${m.top === null ? 0 : (m.top + 1) * 25}% ${m.tea * 25}%`, clipPath: `inset(${(1 - (0.06 + 0.5 * m.level)) * 100}% 0 0)` }} />}
          {m.tea !== null && m.top !== null && m.cov !== null && <span style={{ clipPath: `inset(0 0 ${(1 - m.covered) * 100}%)` }}><CupPic r={{ tea: m.tea, top: m.top, cov: m.cov }} /></span>}
        </div>
        <Take act="cup" label={t("station.bin")} on={() => void desk.trash()} className={s.bin!} />
      </div>
      <div className={s.row}>{[4, 5, 6, 7].map((i) => <Take key={i} act="bowl" i={i - 4} label={name(i)} on={() => void desk.drop(i - 4)} className={s.bowl!} data-empty={desk.stock(i) < 1 || undefined}><IngPic i={i} /><i className={s.bar} style={amount(desk.stock(i))} /></Take>)}</div>
      <div className={s.row}>{[8, 9, 10].map((i) => <Take key={i} act="bottle" i={i - 8} label={name(i)} on={() => void desk.squirtOn(i - 8)} off={() => desk.squirtOff()} className={s.bowl!} data-empty={desk.stock(i) < 1 || undefined}><IngPic i={i} /><i className={s.bar} style={amount(desk.stock(i))} /></Take>)}
        <Take act="lever" label={t("station.lever")} on={() => void desk.pull()} className={s.lever!} data-jam={jam} data-on={desk.cups("tray").length > 0 || undefined} /></div>
    </div>
  );
  const bags = desk.cups("bag"), mach = desk.cups("mach")[0], ready = desk.ready();
  return (
    <div className={s.flat} data-st="giao">
      <div className={s.seats}>{shop.seats.map((g, k) => <Take key={k} act="seat" i={k} label={t("station.seat", { n: k + 1 })} className={s.seat!} data-testid="seat" data-seat={k} data-drink={g ? `${g.tea}${g.top}${g.cov}` : undefined} data-no={(desk.refused?.seat === k && desk.room.now() - desk.refused.at < 700) || undefined}
        on={() => { const c = bags.find((x) => x.id === chosen); choose(null); if (c) desk.give(c, k); }}>{g && g.sat !== null && <CupPic r={g} />}{g?.name && g.sat !== null && <small>{g.name}</small>}</Take>)}</div>
      <div className={s.ledge}>{Array.from({ length: BAGS }, (_, k) => bags.find((c) => c.slot === k)).map((c, k) => (c ? <Take key={c.id} act="bag" i={c.id} label={t("station.bag")} on={() => choose(chosen === c.id ? null : c.id)} className={desk.room.clear ? s.clear! : s.bag!} data-on={chosen === c.id || undefined}>{desk.room.clear && cup(c)}</Take> : <i key={k} />))}</div>
      <div className={s.desk}>
        <div className={s.machine} data-jam={jam}>{mach && cup(mach)}<div>{[0, 1, 2, 3, 4].map((i) => <i key={i} data-on={mach && (ready || desk.room.now() > (shop.readyAt ?? 0) - 1300 + i * 260) ? (ready ? "go" : "") : undefined} />)}</div></div>
        <Take act="button" label={t("station.button")} on={() => void desk.pull()} className={s.button!} data-on={ready || undefined} />
      </div>
      <div className={s.belt}>{desk.cups("belt").map((c) => <Take key={c.id} act="cup" i={c.id} label={t("station.cup")} on={() => void desk.put(c)}>{cup(c)}</Take>)}</div>
    </div>
  );
}
