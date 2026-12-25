/** The two music channels, beside the effects and without their compressor. */
import { onCue, rig } from "../../sound/engine";
import { onSound, soundPrefs } from "../../sound/prefs";
import { volume } from "../../sound/music/score";
import { musicPrefs, onMusic } from "./prefs";

/** the cues of question and answer come through */
const CUE = /^(q\.(number|open|timeup|reveal)|board\.lead|moment\.|end\.|tug\.tumble|race\.finish)/;
const DIP = 10 ** (-4 / 20);

/** loudness at full volume, the same as the game has at its usual 60 % */
const TOP = 0.6 ** 2 * 1.6;

export interface Bus { ctx: AudioContext; question: GainNode; own: GainNode }
let bus: Bus | null = null;
export function musicBus(): Bus | null {
  if (bus) return bus;
  const ctx = rig.start();
  if (!ctx) return null;
  const dip = ctx.createGain(), question = ctx.createGain(), own = ctx.createGain();
  question.connect(dip);
  own.connect(dip);
  dip.connect(ctx.destination);
  const set = () => {
    // a volume of its own: that of the game does not move it, only the switch does
    const p = musicPrefs(), top = soundPrefs().on ? TOP : 0;
    question.gain.setTargetAtTime(top * volume(p.qVolume), ctx.currentTime, 0.03);
    own.gain.setTargetAtTime(top * volume(p.volume), ctx.currentTime, 0.03);
  };
  question.gain.value = own.gain.value = 0;
  set();
  onSound(set);
  onMusic(set);
  onCue.add((id, at) => {
    if (!CUE.test(id)) return;
    dip.gain.setTargetAtTime(DIP, at, 0.03);
    dip.gain.setTargetAtTime(1, at + 0.5, 0.25);
  });
  return (bus = { ctx, question, own });
}
