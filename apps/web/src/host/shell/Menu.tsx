/** The one menu: rare room controls (skip, lock, remove a player) and this computer's settings. */
import type { AnyHostView, HostView, Settings as RoomSettings } from "@harre/core";
import { t, type TextKey } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Icon } from "../../ui/Icon";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Conn } from "../../net/socket";
import { useSound } from "../../sound";
import { musicPrefs, onMusic, setMusic } from "../music/prefs";
import { forgetSlow } from "../motion";
import { reducedMotion, type HostPrefs } from "../settings";
import { hasGl } from "../live/Live";
import s from "./shell.module.css";

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className={s.seg}>
      <legend>{label}</legend>
      <div>
        {options.map(([v, name]) => (
          <label key={v}><input type="radio" name={label} checked={value === v} onChange={() => onChange(v)} /><span>{name}</span></label>
        ))}
      </div>
    </fieldset>
  );
}
export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return <label className={s.sw}><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>;
}

/** a pause of the game in seconds; 0 = the host presses the button */
function Steps({ label, value, options, onChange }: { label: string; value: number; options: number[]; onChange: (ms: number) => void }) {
  const all = options.includes(value) ? options : [value, ...options];
  return (
    <label className={s.steps}><span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>{all.map((ms) => <option key={ms} value={ms}>{ms ? t("settings.seconds", { n: String(ms / 1000).replace(".", ",") }) : t("settings.byHand")}</option>)}</select>
    </label>
  );
}

/** Why the last game had no film (or the next one will have none), in one line; said, not changed. */
function NoFilm({ prefs, set }: { prefs: HostPrefs; set: (p: Partial<HostPrefs>) => void }) {
  const os = reducedMotion() && prefs.motion === "high";
  const why = os && !prefs.force ? "settings.noFilmOs" : prefs.motion === "low" || prefs.motion === "off" ? "settings.noFilmLow" : !hasGl() ? "settings.noFilm3d" : null;
  return (
    <>
      {why && <p className={s.line} data-testid="no-film">{t(why)}</p>}
      {os && <Switch label={t("settings.force")} on={prefs.force} onChange={(force) => set({ force })} />}
    </>
  );
}

export function Prefs({ prefs, set }: { prefs: HostPrefs; set: (p: Partial<HostPrefs>) => void }) {
  const pct = Math.round(prefs.textScale * 100);
  const [sound, setSound] = useSound(), music = useSyncExternalStore(onMusic, musicPrefs);
  return (
    <section className={s.sect} aria-label={t("settings.title")}>
      <h2>{t("settings.title")}</h2>
      <label className={s.range}><span>{t("settings.textScale")}<b>{pct}%</b></span>
        <input type="range" min="0.8" max="1.5" step="0.1" value={prefs.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} />
      </label>
      <Seg label={t("settings.motion")} value={prefs.motion} onChange={(motion) => set({ motion })} options={[["high", t("settings.motionHigh")], ["medium", t("settings.motionMedium")], ["low", t("settings.motionLow")], ["off", t("settings.motionOff")]]} />
      <NoFilm prefs={prefs} set={set} />
      {/* "Tự động" starts over: what was learned before is forgotten */}
      <Seg label={t("settings.slow")} value={prefs.slow} onChange={(slow) => { forgetSlow(); set({ slow }); }} options={[["auto", t("settings.slowAuto")], ["on", t("settings.slowOn")], ["off", t("settings.slowOff")]]} />
      <Seg label={t("settings.theme")} value={prefs.look} onChange={(look) => set({ look })} options={[["light", t("settings.themeLight")], ["dark", t("settings.themeDark")]]} />
      <Switch label={t("settings.sound")} on={sound.on} onChange={(on) => setSound({ on })} />
      <label className={s.range}><span>{t("settings.gameVolume")}<b>{Math.round(sound.volume * 100)}%</b></span>
        <input type="range" min="0.1" max="1" step="0.05" value={sound.volume} disabled={!sound.on} onChange={(e) => setSound({ volume: Number(e.target.value) })} />
      </label>
      <label className={s.range}><span>{t("settings.musicVolume")}<b>{Math.round((music.q ? music.qVolume : 0) * 100)}%</b></span>
        <input type="range" min="0" max="1" step="0.05" value={music.q ? music.qVolume : 0} disabled={!sound.on} onChange={(e) => { const x = Number(e.target.value); setMusic(x ? { q: true, qVolume: x, volume: x } : { q: false }); }} />
      </label>
    </section>
  );
}

/** One quiet line for whoever wonders why phones lag: this machine's round trip, and the phones the room knows to be slow or gone. */
export function LineNote({ v, slow, conn }: { v: AnyHostView; slow: number; conn: Conn | null }) {
  const [ms, setMs] = useState(conn?.lag ?? null);
  useEffect(() => {
    conn?.sync();
    const read = setInterval(() => setMs(conn?.lag ?? null), 500), ask = setInterval(() => conn?.sync(), 5000);
    return () => { clearInterval(read); clearInterval(ask); };
  }, [conn]);
  const lost = [...v.players, ...("watchers" in v ? v.watchers : [])].filter((p) => !p.connected).length;
  return <p className={s.line} data-testid="line">{t("net.line", { ms: ms === null ? "…" : Math.round(ms), slow, lost })}</p>;
}

export function RoomMenu({ v, cmd, onClose }: { v: AnyHostView; cmd: (c: object) => void; onClose: () => void }) {
  const quiz = "settings" in v && "qi" in v ? (v as HostView) : null;
  const rs = quiz?.settings as (RoomSettings & { speed?: boolean; guess?: boolean }) | undefined;
  const everyone = [...v.players, ...("watchers" in v ? v.watchers : [])];
  const canSkip = quiz?.question && quiz.question.type !== "info" && (v.phase === "intro" || v.phase === "open");
  const set = (settings: Partial<RoomSettings>) => cmd({ t: "settings", settings });
  const flag = (key: "speed" | "guess" | "partial" | "ignoreDiacritics" | "lateJoin", label: TextKey) =>
    rs && typeof rs[key] === "boolean" && <Switch key={key} label={t(label)} on={rs[key] as boolean} onChange={(on) => cmd({ t: "settings", settings: { [key]: on } })} />;
  return (
    <>
      <section className={s.sect}>
        <div className={s.rows}>
          {canSkip && <button type="button" onClick={() => { cmd({ t: "skip" }); onClose(); }}><Icon n="skip" />{t("q.hostSkip")}</button>}
          <button type="button" onClick={() => cmd({ t: "lockRoom", on: !v.locked })}><Icon n={v.locked ? "lockOpen" : "lock"} />{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>{/* slop-ok: a text key */}
        </div>
      </section>
      {rs && v.phase === "lobby" && !("mode" in v && (v.mode === "tug" || v.mode === "race")) && (
        <section className={s.sect}>
          <h2>{t("host.gameOptions")}</h2>
          {flag("speed", "settings.speed")}
          {flag("guess", "guess.setting")}
          <Seg label={t("settings.hideBoard")} value={String(rs.hideBoardLast)} onChange={(n) => cmd({ t: "settings", settings: { hideBoardLast: Number(n) } })}
              options={[["0", t("settings.hideBoard0")], ["3", t("settings.hideBoardN", { n: 3 })], ["4", t("settings.hideBoardN", { n: 4 })], ["5", t("settings.hideBoardN", { n: 5 })]]} />
          <Switch label={t("settings.phoneResult")} on={rs.phoneResult === "atBoard"} onChange={(on) => cmd({ t: "settings", settings: { phoneResult: on ? "atBoard" : "never" } })} />
          <details className={s.more}>
            <summary>{t("settings.more")}</summary>
            {flag("lateJoin", "settings.lateJoin")}
            {flag("partial", "settings.partial")}
            {flag("ignoreDiacritics", "settings.ignoreDiacritics")}
            <Steps label={t("settings.intro")} value={rs.introMs} options={[2000, 3000, 5000, 8000, 0]} onChange={(introMs) => set({ introMs })} />
            <Steps label={t("settings.closed")} value={rs.closedMs} options={[1500, 3000, 5000, 0]} onChange={(closedMs) => set({ closedMs })} />
          </details>
        </section>
      )}
      {everyone.length > 0 && (
        <section className={s.sect}>
          <h2>{t("lobby.hostPlayerCount", { count: everyone.length })}</h2>
          <ul className={s.people}>
            {everyone.map((p) => (
              <li key={p.id} data-offline={!p.connected || undefined}>
                <Avatar id={p.id} bust className={s.face} /><span>{p.name}</span>
                <button type="button" onClick={() => cmd({ t: "kick", playerId: p.id })} aria-label={`${t("host.kick")} ${p.name}`}>{t("host.kick")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
