/** What each personality does while it waits, looks like, and how it stands when all eyes are on it. */
import type { Avatar, Expression, Personality } from "./avatars";

export const HABITS: Record<Personality, string[]> = {
  confident: ["Idle_Look", "Wave", "Pose_Proud", "Hop"],
  shy: ["Idle_Look", "Pose_Shy", "Idle_Stretch", "Idle_Phone"],
  silly: ["Hop", "Dance_A", "Pose_Silly", "Wave"],
  cool: ["Idle_Phone", "Idle_Look", "Dance_B", "Pose_Cool"],
  sweet: ["Wave", "Clap", "Pose_Peace", "Idle_Look"],
  dramatic: ["Cheer", "Pose_Silly", "Dance_C", "Idle_Stretch"],
  sleepy: ["Idle_Stretch", "Idle_Phone", "Idle_Look", "Idle_Stretch"],
};
export const MOOD: Record<Personality, Expression> = { confident: "smile", shy: "shy", silly: "laugh", cool: "smug", sweet: "smile", dramatic: "wink", sleepy: "sleepy" };
export const PRIDE: Record<Personality, string> = { confident: "Pose_Hero", shy: "Pose_Shy", silly: "Pose_Silly", cool: "Pose_Cool", sweet: "Pose_Heart", dramatic: "Pose_Selfie", sleepy: "Pose_Peace" };
/** into a held pose that breathes */
export const pride = (a: Avatar) => a.play(PRIDE[a.personality], { hold: true, fade: 0.25 });

/** One idle person: a glance, a stretch, a wave now and then, never in step with the neighbours. */
export class Loiter {
  private next: number;
  private end = 0;
  private t = 0;
  constructor(readonly av: Avatar, readonly every: readonly [number, number] = [4, 9]) {
    this.next = Math.random() * every[1];
    av.setExpr(MOOD[av.personality]);
  }
  /** nothing for so many seconds */
  hush(secs: number) {
    this.next = this.t + secs;
    this.end = 0;
  }
  update(dt: number) {
    this.t += dt;
    const a = this.av;
    if (this.end && this.t > this.end) {
      this.end = 0;
      a.rest();
    }
    if (this.t < this.next || a.busy || a.moving) return;
    this.next = this.t + this.every[0] + Math.random() * (this.every[1] - this.every[0]);
    const c = HABITS[a.personality];
    a.play(c[Math.floor(Math.random() * c.length)]!, { speed: 0.92 + Math.random() * 0.16 });
    if (!a.busy) this.end = this.t + 1.8 + Math.random() * 1.4;
    if (Math.random() < 0.4) a.setExpr((["smile", "laugh", "wink"] as const)[Math.floor(Math.random() * 3)]!, 1.5 + Math.random() * 1.5);
  }
}
