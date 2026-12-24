/** The 3D scenes of the quiz screens and what they share. Loaded lazily by Live.tsx; nothing here is needed for the flat screens. */
import * as THREE from "three";
import { AvatarFactory, type Avatar } from "../../three/avatars";
import { Fx } from "../../three/fx";
import { Stage3D } from "../../three/stage";
import { Tags } from "../../three/tags";
import type { CueId, PlayOpts } from "../../sound";
import { Hall, loadHall, type HallState } from "./hall";
import { Props } from "./field";
import { Film, type FilmState } from "./film/film";
import { MomentScene, type MomentState } from "./moment";
import { PodiumPeople, type PodiumState } from "./podium";
import { Race, type RaceScene } from "./race";
import { Tug, type TugScene } from "./tug";

export interface SceneState { hall: HallState; podium: PodiumState; tug: TugScene; race: RaceScene; moment: MomentState; film: FilmState }
export type SceneKind = keyof SceneState;
export interface Runner<K extends SceneKind> { set(s: SceneState[K]): void; dispose(): void }
export interface Env {
  area: () => HTMLElement | null;
  /** motion level low: final states, no travel */
  still: boolean;
  /** duration factor of the motion level */
  k: number;
  /** no confetti, no camera drift */
  calm: boolean;
  css: Record<string, string>;
  say: (id: CueId, o?: PlayOpts) => void;
  onLost: () => void;
  dead: () => boolean;
}
export interface Rect { x: number; y: number; w: number; h: number }
/** what a scene gets to work with */
export interface Ctx extends Omit<Env, "say" | "area" | "onLost" | "dead"> {
  el: HTMLElement;
  stage: Stage3D;
  f: AvatarFactory;
  tags: Tags;
  /** yard.glb, for the scenes on the sports ground */
  props: Props | null;
  fx: Fx;
  /** px of the screen per px of a 1600-wide stage */
  u: number;
  /** the part of the canvas the scene is framed in */
  region: () => Rect;
  /** a sound at a place in the world: left and right as seen on screen */
  say: (id: CueId, at?: THREE.Vector3 | null, o?: PlayOpts) => void;
  vec: (x: number, y: number, z: number) => THREE.Vector3;
}
export interface Scene<S> {
  set(s: S): void;
  update(dt: number): void;
  /** the picture changed size */
  layout(): void;
  people(): Avatar[];
  dispose(): void;
}
type Area = { x: number; z: number; size: number };
/** `field` = a world of its own on the sports ground; without it the page's ground shows through. `props` = needs yard.glb */
const SCENES: { [K in SceneKind]: { make: (c: Ctx, set: THREE.Group | null) => Scene<SceneState[K]>; field?: Area; props?: boolean; /** an indoor set of its own */ room?: Area; set?: (s: SceneState[K]) => { field?: Area; golden?: boolean; shadows?: boolean; area?: Area } } } = {
  hall: { make: (c, set) => new Hall(c, set!), room: { x: 0, z: 0, size: 9 } },
  podium: { make: (c) => new PodiumPeople(c) },
  moment: { make: (c) => new MomentScene(c) },
  tug: { make: (c) => new Tug(c), field: { x: 0, z: -3, size: 17 } },
  race: { make: (c) => new Race(c), field: { x: 0, z: -3, size: 17 } },
  film: { make: (c) => new Film(c), props: true, set: (s) => (s.set === "yard" ? { field: { x: 0, z: -2, size: 15 }, golden: true } : { area: { x: 0, z: -0.5, size: 6.5 }, shadows: true }) },
};

export const warm = (field: boolean) => Promise.all([AvatarFactory.load(), field ? Props.load() : null]);

export async function start<K extends SceneKind>(kind: K, el: HTMLElement, state: SceneState[K], env: Env): Promise<Runner<K> | null> {
  const S = SCENES[kind];
  const [f, props, set] = await Promise.all([AvatarFactory.load(), S.field || S.props ? Props.load() : null, S.room ? loadHall() : null]);
  if (S.room) await f.dances();
  if (env.dead()) return null;
  const { field, area, golden, shadows } = { field: S.field, ...S.set?.(state) } as ReturnType<NonNullable<typeof S.set>>;
  const stage = new Stage3D(el, { onLost: env.onLost, clear: !field && !S.room, room: S.room && "#20242c", area: S.room ?? field ?? area, golden, shadows, perf: new URLSearchParams(location.search).has("perf") });
  stage.run(false);
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0";
  el.append(layer);
  const tags = new Tags(layer);
  const fx = new Fx();
  stage.scene.add(fx.group);
  const v = new THREE.Vector3();
  const region = (): Rect => {
    const b = el.getBoundingClientRect(), a = env.area()?.getBoundingClientRect();
    return a && a.width > 20 && a.height > 20 ? { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height } : { x: 0, y: 0, w: b.width || 1, h: b.height || 1 };
  };
  const ctx: Ctx = {
    el, stage, f, props, tags, fx, region, u: 1, still: env.still, k: env.k, calm: env.calm, css: env.css,
    vec: (x, y, z) => new THREE.Vector3(x, y, z),
    say: (id, at, o) => env.say(id, { ...(at ? { pan: Math.max(-1, Math.min(1, v.copy(at).project(stage.camera).x)) * 0.8 } : {}), ...o }),
  };
  const measure = () => {
    const b = el.getBoundingClientRect();
    ctx.u = Math.min(b.width / (b.width < b.height ? 760 : 1600), b.height / 900) || 1;
    el.style.setProperty("--u", `${ctx.u}px`);
    const r = region();
    stage.director.window(r.w === b.width && r.h === b.height ? null : r);
    tags.remeasure();
  };
  measure();
  const scene = S.make(ctx, set) as Scene<SceneState[K]>;
  scene.set(state);
  const each = (dt: number) => {
    scene.update(dt);
    fx.update(dt);
    const { w, h } = stage.size;
    tags.update(dt, stage.camera, w, h);
  };
  stage.each(each);
  const ro = new ResizeObserver(() => {
    measure();
    scene.layout();
  });
  ro.observe(el);
  const a = env.area();
  if (a) ro.observe(a);
  stage.step(0);
  stage.run(true);
  if (new URLSearchParams(location.search).has("gl")) (window as unknown as Record<string, unknown>).live = { kind, stage, scene, ctx };
  return {
    set: (s) => scene.set(s),
    dispose() {
      ro.disconnect();
      scene.dispose();
      tags.clear();
      f.release();
      props?.release();
      stage.dispose();
      layer.remove();
    },
  };
}
