/** Lobby switches shared by the quiz modes: speed points and class guess. */
import type { Settings } from "@harre/core";
import { t } from "../text/t";

export function Options({ settings, cmd, guess = true }: { settings: Settings; cmd: (c: object) => void; guess?: boolean }) {
  const box = (key: "speed" | "guess", label: string) => (
    <label><input type="checkbox" checked={settings[key]} onChange={(e) => cmd({ t: "settings", settings: { [key]: e.target.checked } })} /> {label}</label>
  );
  return <>{box("speed", t("settings.speed"))}{guess && box("guess", t("guess.setting"))}</>;
}
