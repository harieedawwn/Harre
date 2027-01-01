/**
 * Pictures of people in a pose for the places on the trees: one person in the pose of their character, or a team of three as a squad. Taken by a small renderer
 * of its own that comes for a batch and goes again. Which squad fits whom is proved over every outfit, hat and thing on a back by tools/3d/photos.mjs.
 */
import * as THREE from "three";
import { AvatarFactory, type Avatar, type Expression } from "./avatars";
import { PRIDE } from "./habits";
import { lights } from "./look";
import { Pace } from "./pace";

/** one of a squad: where they stand, how they are turned (rad, + = to the right of the picture), how far down they have gone, what they do */
export interface Place { x: number; y: number; z: number; h: number; clip: string; face: Expression }
const p = (x: number, y: number, z: number, h: number, clip: string, face: Expression): Place => ({ x, y, z, h, clip, face });
/** the one in front first, then left and right behind */
export const SQUADS: readonly (readonly [Place, Place, Place])[] = [
  [p(0, 0.08, 1, 0, "Pose_Peace", "laugh"), p(-0.56, 0.47, 0.05, 0.42, "Pose_Cool", "smug"), p(0.56, 0.56, -0.45, -0.42, "Pose_Hero", "determined")],
  [p(0, 0.02, 1, 0.1, "Pose_Cool", "smug"), p(-0.56, 0.56, -0.45, 0.45, "Pose_Hero", "smile"), p(0.56, 0.47, 0.05, -0.35, "Pose_Peace", "wink")],
  [p(0, 0.08, 1, 0, "Pose_Hero", "determined"), p(-0.56, 0.47, 0.05, 0.5, "Pose_Cool", "smug"), p(0.56, 0.56, -0.45, -0.5, "Pose_Cool", "angry_cute")],
  [p(0, 0.08, 1, -0.15, "Pose_Silly", "laugh"), p(-0.56, 0.47, -0.45, 0.38, "Pose_Peace", "laugh"), p(0.56, 0.56, 0.05, -0.42, "Pose_Cool", "smug")],
  [p(0, 0, 1, 0, "Pose_Heart", "smile"), p(-0.56, 0.56, 0.05, 0.4, "Pose_Shy", "shy"), p(0.56, 0.47, -0.45, -0.38, "Pose_Peace", "smile")],
  [p(0, 0.08, 1, 0.1, "Pose_Shy", "smile"), p(-0.56, 0.47, -0.45, 0.35, "Pose_Hero", "laugh"), p(0.56, 0.56, 0.05, -0.45, "Pose_Heart", "smile")],
  [p(0, 0.08, 1, 0, "Pose_Cool", "determined"), p(-0.56, 0.56, 0.05, 0.45, "Pose_Silly", "laugh"), p(0.56, 0.47, -0.45, -0.4, "Pose_Hero", "smug")],
  [p(0, 0.05, 1, -0.1, "Pose_Peace", "wink"), p(-0.56, 0.47, -0.45, 0.4, "Pose_Heart", "smile"), p(0.56, 0.56, 0.05, -0.45, "Pose_Silly", "laugh")],
];
const LONE: Record<string, Expression> = { Pose_Hero: "determined", Pose_Shy: "shy", Pose_Silly: "laugh", Pose_Cool: "smug", Pose_Heart: "smile", Pose_Selfie: "wink", Pose_Peace: "laugh" };
/** the pose is reached, and held */
const AT = 1.2;

export function strike(a: Avatar, at: Place) {
  a.onGround = () => at.y; a.place(at.x, at.z, at.h); a.play(at.clip, { hold: true, fade: 0 }); a.setExpr(at.face);
  for (let t = 0; t < AT; t += 1 / 20) a.update(1 / 20);
  a.wearFace(at.face, false); a.root.updateMatrixWorld(true);
}
/** heads and chests fill the square; the legs stay outside */
export const lens = (squad: boolean) => { const c = new THREE.PerspectiveCamera(14, 1, 0.5, 20), y = squad ? 1.27 : 0.95; c.position.set(0, y, squad ? 6.27 : 4.48); c.lookAt(0, y, 0); c.updateMatrixWorld(); return c; };
export const placesOf = (n: number, pick: number, clip: string): readonly Place[] => {
  const s = SQUADS[pick % SQUADS.length]!;
  if (n >= 3) return s;
  // two stand side by side, a little turned to each other
  if (n === 2) return [{ ...s[1], x: -0.44, y: 0.42, z: 0.35, h: 0.25 }, { ...s[2], x: 0.44, y: 0.52, z: -0.2, h: -0.3 }];
  return [{ x: 0, y: 0, z: 0, h: pick % 2 ? 0.16 : -0.16, clip, face: LONE[clip] ?? "smile" }];
};

export interface Shot { key: string; people: readonly { id: string; code: string }[]; /** which squad */ pick: number }
const SIZE = 384;
const done = new Map<string, HTMLCanvasElement>(), waiting: { shot: Shot; tell: (c: HTMLCanvasElement) => void }[] = [];
let working = false;
/** the picture, as soon as it has been taken */
export const photo = (shot: Shot): Promise<HTMLCanvasElement> => { const c = done.get(shot.key); return c ? Promise.resolve(c) : new Promise((tell) => { waiting.push({ shot, tell }); if (!working) void work(); }); };
export const taken = (key: string) => done.get(key);
async function work() {
  working = true;
  const f = await AvatarFactory.load(), pace = new Pace(), r = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: false });
  r.setClearColor(0, 0); r.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene(), { sun, fill } = lights(4, 0, 0); sun.castShadow = false; scene.add(sun, sun.target, fill);
  try {
    for (let j = waiting.shift(); j; j = waiting.shift()) {
      if (!done.has(j.shot.key)) {
        await pace.breathe(true);
        const c = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }), list = j.shot.people.slice(0, 3), all: Avatar[] = [];
        for (const q of list) { const a = f.spawn(q.code, "", { id: q.id }); all.push(a); await pace.breathe(true); }
        placesOf(list.length, j.shot.pick, PRIDE[all[0]!.personality]).forEach((at, i) => { strike(all[i]!, at); scene.add(all[i]!.root); });
        r.render(scene, lens(list.length > 1)); c.getContext("2d")!.drawImage(r.domElement, 0, 0);
        for (const a of all) { a.root.removeFromParent(); a.dispose(); }
        done.set(j.shot.key, c); if (done.size > 90) done.delete(done.keys().next().value!);
      }
      j.tell(done.get(j.shot.key)!);
    }
  } finally { working = false; r.dispose(); r.forceContextLoss(); if (waiting.length) void work(); }
}
