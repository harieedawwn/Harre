/**
 * Hide-and-seek on the projector: a stage of set pieces, a seeker with a torch light that searches
 * along the server's path (timed from seekAt), then the hero moment with the caught name(s).
 * Lazy-loaded from host/App only for picker rooms.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { SEEKER_START, spotLayout, type HostView, type PickerHostView, type PickHistory, type SeekStep } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { level, loadGsap } from "../motion";
import { Lobby } from "../Screens";
import { Prop } from "./props";
import hs from "../host.module.css";
import s from "./picker.module.css";

type Gsap = Awaited<ReturnType<typeof loadGsap>>;
const HIST = "harre.picker.hist";
const KEEP = 6;
/** seeker stands beside the set piece (clear of its number), its light on the piece */
const BODY_DX = 118;
const BODY_DY = 8;

// ---------- pick history (this device = this class) ----------
function readHist(): { round: string; names: string[] }[] {
  try {
    const h = JSON.parse(localStorage.getItem(HIST) ?? "[]");
    return Array.isArray(h) ? h : [];
  } catch {
    return [];
  }
}
export function historyForSeek(): PickHistory {
  const h = readHist();
  const last = h.at(-1)?.names ?? [];
  const recent = [...new Set(h.slice(0, -1).flatMap((r) => r.names))];
  return { recent: recent.slice(0, 200), last: last.slice(0, 20) };
}
function remember(id: string, names: string[]) {
  const h = readHist();
  if (h.some((r) => r.round === id)) return;
  h.push({ round: id, names });
  localStorage.setItem(HIST, JSON.stringify(h.slice(-KEEP)));
}

// ---------- seek timeline ----------
function buildSeek(g: Gsap, root: HTMLElement, path: SeekStep[], n: number, lv: string) {
  const pos = spotLayout(n);
  const seeker = root.querySelector<HTMLElement>("[data-seeker]")!;
  const body = seeker.querySelector<HTMLElement>("[data-body]")!;
  const eyes = seeker.querySelector<HTMLElement>("[data-eyes]")!;
  const light = root.querySelector<HTMLElement>("[data-light]")!;
  const props = [...root.querySelectorAll<HTMLElement>("[data-prop]")];
  const still = lv === "off" || lv === "low";
  const tl = g.timeline({ paused: true });
  g.set([light, seeker], { xPercent: -50, yPercent: -50 });
  g.set(light, { x: SEEKER_START.x, y: SEEKER_START.y, scale: 1, autoAlpha: 0 });
  g.set(seeker, { x: SEEKER_START.x + BODY_DX, y: SEEKER_START.y, autoAlpha: 1 });
  g.set(props, { clearProps: "transform" });
  tl.to(light, { autoAlpha: 1, duration: still ? 0.18 : 0.5, ease: "power2.out" }, 0);
  let tPrev = 0;
  let prev = SEEKER_START;
  for (const st of path) {
    const p = pos[st.spot]!;
    const prop = props[st.spot]!;
    const arrive = st.at / 1000;
    const hold = st.hold / 1000;
    const walk = Math.max(0.05, arrive - tPrev);
    if (still) {
      // low/off: hop between spots with a short fade, no travel
      tl.set([light], { x: p.x, y: p.y - 35 }, arrive).set(seeker, { x: p.x + BODY_DX, y: p.y + BODY_DY }, arrive);
      if (lv === "low") tl.fromTo(seeker, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18 }, arrive);
    } else {
      const ant = Math.min(0.16, walk * 0.2);
      const dir = Math.sign(p.x - prev.x) || 1;
      // anticipation: squash and look where it is going, then travel and settle
      tl.to(body, { scaleY: 0.86, scaleX: 1.1, duration: ant, ease: "power2.out" }, tPrev)
        .to(eyes, { x: 7 * dir, duration: ant, ease: "power2.out" }, tPrev)
        .to(light, { x: p.x, y: p.y - 35, duration: walk - ant, ease: "power2.inOut" }, tPrev + ant * 0.6)
        .to(seeker, { x: p.x + BODY_DX, y: p.y + BODY_DY, duration: walk - ant, ease: "power2.inOut" }, tPrev + ant)
        .to(body, { scaleY: 1.04, scaleX: 0.96, duration: Math.min(0.2, walk * 0.3), ease: "power1.out" }, tPrev + ant)
        .to(body, { scaleY: 1, scaleX: 1, duration: 0.35, ease: "back.out(2.5)" }, arrive - 0.04)
        .to(eyes, { x: 0, duration: 0.2, ease: "power2.out" }, arrive);
      const beat = arrive + 0.08;
      if (st.kind === "glance") {
        tl.to(eyes, { x: -6, duration: 0.14, ease: "power2.out" }, beat).to(eyes, { x: 6, duration: 0.18, ease: "power2.inOut" }).to(eyes, { x: 0, duration: 0.12 });
      } else if (st.kind === "search") {
        tl.to(prop, { rotation: -3, transformOrigin: "50% 100%", duration: 0.1, ease: "power1.inOut", yoyo: true, repeat: 3 }, beat)
          .to(eyes, { y: -4, duration: 0.15, yoyo: true, repeat: 1 }, beat + 0.1)
          .set(prop, { rotation: 0 }, beat + 0.45);
      } else if (st.kind === "fake") {
        // the near-miss: lift, hold, nobody there, put it back
        const up = Math.min(0.32, hold * 0.25);
        tl.to(prop, { y: -26, rotation: -4, transformOrigin: "50% 100%", duration: up, ease: "power3.out" }, beat)
          .to(eyes, { scale: 1.35, duration: 0.16, ease: "back.out(3)" }, beat + up * 0.6)
          .to(prop, { y: 0, rotation: 0, duration: 0.22, ease: "power2.in" }, beat + hold * 0.62)
          .to(eyes, { scale: 1, duration: 0.2 }, beat + hold * 0.62)
          .to(body, { y: 6, duration: 0.16, yoyo: true, repeat: 1, ease: "power1.inOut" }, beat + hold * 0.7);
      } else {
        // catch: the piece flips up, the light opens, the seeker hops
        tl.to(prop, { y: -64, rotation: -9, transformOrigin: "50% 100%", duration: 0.5, ease: "back.out(2)" }, beat + 0.12)
          .to(light, { scale: 1.45, duration: 0.6, ease: "expo.out" }, beat + 0.12)
          .to(body, { y: -26, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1 }, beat)
          .to(eyes, { scale: 1.3, duration: 0.2, ease: "back.out(3)" }, beat);
      }
    }
    tPrev = arrive + hold;
    prev = p;
  }
  return tl;
}

// ---------- scene ----------
function Scene({ v, now }: { v: PickerHostView; now: () => number }) {
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const pos = spotLayout(v.spots);
  const seeking = v.phase === "seeking" || ((v.phase === "caught" || v.phase === "ended") && !!v.path);

  useLayoutEffect(() => {
    if (!seeking || !v.path || !root.current) return;
    let dead = false;
    let tl: ReturnType<Gsap["timeline"]> | null = null;
    let call: ReturnType<Gsap["delayedCall"]> | null = null;
    void loadGsap().then((g) => {
      if (dead || !root.current) return;
      tl = buildSeek(g, root.current, v.path!, v.spots, level());
      const el = (now() - v.seekAt) / 1000;
      if (v.phase !== "seeking" || el >= tl.duration()) tl.progress(1);
      else if (el < 0) call = g.delayedCall(-el, () => tl?.play());
      else tl.seek(el).play();
    });
    return () => {
      dead = true;
      call?.kill();
      tl?.kill();
    };
    // the timeline belongs to one seek; caught keeps it at its end
  }, [v.seed, seeking]);

  // hero moment: the caught name(s)
  useEffect(() => {
    if (v.phase !== "caught" || !card.current) return;
    remember(`${v.code}:${v.round}:${v.seed}`, (v.caught ?? []).map((c) => c.name));
    const lv = level();
    if (lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead || !card.current) return;
      const items = card.current.querySelectorAll("[data-name]");
      if (lv === "low") g.from(card.current, { autoAlpha: 0, duration: 0.18 });
      else
        g.timeline()
          .from(card.current.querySelector("[data-found]"), { autoAlpha: 0, y: 16, duration: 0.4, ease: "power3.out" })
          .from(items, { autoAlpha: 0, scale: 0.6, y: 30, duration: 0.6, ease: "back.out(2.2)", stagger: 0.12 }, 0.12);
    });
    return () => {
      dead = true;
    };
  }, [v.phase, v.round]);

  const caught = v.phase === "caught" || v.phase === "ended" ? (v.caught ?? []) : [];
  const nameSize = caught.length <= 1 ? 96 : caught.length === 2 ? 68 : 48;
  return (
    <Stage>
      <div ref={root} className={s.scene} data-phase={v.phase}>
        <div className={hs.top}>
          <span className={hs.title}>{t("picker.title")}</span>
          {v.phase === "hiding" && (
            <span className={s.count} data-testid="hidden">{t("picker.hidden", { hidden: v.hidden, total: v.connected })}</span>
          )}
        </div>
        {v.phase === "hiding" && (
          <p className={s.join}>
            {t("lobby.hostJoinAt")} <b>{location.host}</b> <b className={s.code}>{v.code}</b>
          </p>
        )}
        <div className={s.set}>
          {pos.map((p, i) => (
            <div key={i} className={s.spot} style={{ left: p.x, top: p.y, zIndex: Math.round(p.y), ["--cc" as string]: `var(--c${(i % 4) + 1})` }}>
              <div className={s.prop} data-prop>
                <Prop k={i} />
              </div>
              <b className={s.num}>{i + 1}</b>
            </div>
          ))}
        </div>
        <div className={s.light} data-light aria-hidden="true" />
        <div className={s.seeker} data-seeker aria-hidden="true">
          <div className={s.body} data-body>
            <div className={s.eyes} data-eyes>
              <i />
              <i />
            </div>
          </div>
        </div>
        {v.phase === "hiding" && v.hidden === 0 && <p className={s.none}>{t("picker.noneHidden")}</p>}
        {caught.length > 0 && (
          <div ref={card} className={s.card} data-testid="caught">
            <p className={s.found} data-found>{t("picker.found")}</p>
            <div className={s.names} style={{ fontSize: nameSize }}>
              {caught.map((c) => (
                <span key={c.id} className={s.name} data-name style={{ ["--cc" as string]: `var(--c${(c.spot % 4) + 1})` }}>
                  {c.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Stage>
  );
}

// ---------- host controls ----------
interface Props {
  v: PickerHostView;
  cmd: (c: object) => void;
  now: () => number;
  onNew: () => void;
}

export default function PickerHost({ v, cmd, now, onNew }: Props) {
  const set = (settings: object) => cmd({ t: "pickerSettings", settings });
  let ctl: React.ReactNode = null;
  if (v.phase === "lobby") {
    ctl = (
      <>
        <button className={hs.btn} onClick={() => cmd({ t: "start" })} disabled={v.players.length === 0}>{t("lobby.hostStart")}</button>
        <button className={hs.btn2} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>
        <label className={s.opt}>{t("picker.pace")}
          <select value={v.settings.pace} onChange={(e) => set({ pace: e.target.value })}>
            <option value="fast">{t("picker.paceFast")}</option>
            <option value="cinematic">{t("picker.paceCinematic")}</option>
          </select>
        </label>
        <label className={s.opt}>{t("picker.catches")}
          <select value={v.settings.catches} onChange={(e) => set({ catches: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className={s.opt}>{t("picker.spots")}
          <select value={v.settings.spots} onChange={(e) => set({ spots: Number(e.target.value) })}>
            <option value={0}>{t("picker.spotsAuto")}</option>
            {[6, 7, 8, 9, 10, 11, 12].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </>
    );
  } else if (v.phase === "hiding") {
    ctl = <button className={hs.btn} onClick={() => cmd({ t: "seek", history: historyForSeek() })} disabled={v.hidden === 0}>{t("picker.hostSeek")}</button>;
  } else if (v.phase === "caught") {
    ctl = (
      <>
        <button className={hs.btn} onClick={() => cmd({ t: "next" })}>{t("picker.hostAgain")}</button>
        <button className={hs.btn2} onClick={() => { cmd({ t: "end" }); onNew(); }}>{t("host.newGame")}</button>
      </>
    );
  } else if (v.phase === "ended") {
    ctl = <button className={hs.btn} onClick={onNew}>{t("host.newGame")}</button>;
  }
  // the classic lobby screen only needs title, code and players
  const lobbyView = { ...v, title: t("picker.title") } as unknown as HostView;
  return (
    <>
      {v.phase === "lobby" ? <Lobby v={lobbyView} cmd={cmd} /> : <Scene key={v.round} v={v} now={now} />}
      <div className={hs.ctl}>{ctl}</div>
    </>
  );
}
