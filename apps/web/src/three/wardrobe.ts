/** avatar.glb (P11): bodies, hair, clothes and sculpted faces by slot, prepared so that one avatar is one body mesh and one face mesh. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { drape, press, readFits, type Fits } from "./press";

export const EXPRESSIONS = ["neutral", "smile", "laugh", "proud", "smug", "wink", "surprised", "worried", "sad", "cry_happy", "determined", "sleepy", "shy", "angry_cute", "kiss", "dizzy"] as const;
export type Expression = (typeof EXPRESSIONS)[number];

interface FaceSet {
  expressions: Record<string, { eyes: string; brows: string; mouth: string; extra: string | null }>;
  blink: string;
  blinks: string[];
}
export const SKINS = [0xffe0c7, 0xf7cba8, 0xe2aa80, 0xb27650, 0x926046];
export const HAIRS = [0x342b3a, 0x5c3c30, 0x8c5232, 0xdea85c, 0x9e9cac, 0x922e42, 0x384a80, 0xf6a8bc];
/** the seeker: detective coat, beret, moustache */
export const SEEKER_CODE = "0100t990";

const two = (n: number) => String(n).padStart(2, "0");
const slots = (code: string) => [...code.padEnd(8, "0")].map((x) => parseInt(x, 36) || 0);

export class Wardrobe {
  /** joint names in the order the skin indices use */
  readonly bones: string[];
  readonly atlas: THREE.Texture | null;
  private parts = new Map<string, THREE.BufferGeometry>();
  /** per vertex of a hairstyle: which tail or bun it belongs to */
  private tails = new Map<string, Uint8Array>();
  private faces = new Map<string, THREE.BufferGeometry>();

  /** brings positions into the space of the rig */
  private q: THREE.Matrix4;

  private constructor(readonly rig: THREE.Object3D, private set: FaceSet, private fits: Fits) {
    const meshes: THREE.SkinnedMesh[] = [];
    rig.traverse((n) => (n as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(n as THREE.SkinnedMesh));
    const skin = meshes[0]!.skeleton;
    this.bones = skin.bones.map((b) => b.name);
    this.atlas = (meshes[0]!.material as THREE.MeshStandardMaterial).map;
    // positions are quantised, their scale sits in the inverse bind matrices: bring them into rig space once
    rig.updateMatrixWorld(true);
    this.q = rig.matrixWorld.clone().invert().multiply(skin.bones[0]!.matrixWorld).multiply(skin.boneInverses[0]!);
    for (const m of meshes) this.add(m);
    // only the skeleton stays in the rig that every avatar clones
    const root = skin.bones.find((b) => !(b.parent as THREE.Bone | null)?.isBone)!;
    for (const c of [...rig.children]) if (c !== root) c.removeFromParent();
  }

  static async from(scene: THREE.Object3D, base: string): Promise<Wardrobe> {
    const [set, fits] = await Promise.all(["faces", "hats"].map(async (n) => {
      const r = await fetch(`${base}/avatar/${n}.json`);
      if (!r.ok) throw new Error(`${n}.json missing`);
      return r.json() as Promise<unknown>;
    }));
    const rig = scene.getObjectByName("Rig") ?? scene;
    rig.removeFromParent();
    return new Wardrobe(rig, set as FaceSet, readFits(fits as Parameters<typeof readFits>[0]));
  }

  /** a garment that came later (dressing room on the phone) */
  add(m: THREE.Mesh) {
    this.parts.set(m.name, this.bake(m, this.q));
  }
  /** the parts of a code that are not here yet */
  missing(code: string): string[] {
    const c = slots(code);
    return [`hair_${two(c[2]!)}`, ...this.worn(c)].filter((n) => n && !this.parts.has(n));
  }
  private worn = (c: number[]) => [`body_${c[0]! % 2}`, `outfit_${two(c[4]!)}`, c[5] ? `hat_${two(c[5])}` : "", c[6] ? `face_${two(c[6])}` : "", c[7] ? `back_${two(c[7])}` : ""];
  private bake(m: THREE.Mesh, q: THREE.Matrix4): THREE.BufferGeometry {
    const src = m.geometry;
    const n = src.getAttribute("position").count;
    const g = new THREE.BufferGeometry();
    const v = new THREE.Vector3();
    const read = (name: string, size: number, f?: () => void) => {
      const a = src.getAttribute(name);
      const out = new Float32Array(n * size);
      for (let i = 0; i < n; i++) {
        if (f) {
          v.fromBufferAttribute(a as THREE.BufferAttribute, i);
          f();
          v.toArray(out, i * 3);
        } else for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
      }
      return new THREE.BufferAttribute(out, size);
    };
    g.setAttribute("position", read("position", 3, () => v.applyMatrix4(q)));
    g.setAttribute("normal", read("normal", 3, () => v.normalize()));
    g.setAttribute("uv", read("uv", 2));
    const col = src.getAttribute("color");
    const eye = m.name.startsWith("eyes_") ? 1 : 0;
    const mask = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) mask.set([col ? col.getX(i) : 0, col ? col.getY(i) : 0, eye], i * 3);
    g.setAttribute("mask", new THREE.BufferAttribute(mask, 3));
    if (/^hair|^scalp/.test(m.name)) this.tails.set(m.name, Uint8Array.from({ length: n }, (_, i) => Math.round((col?.getZ(i) ?? 0) * 4)));
    const ji = src.getAttribute("skinIndex");
    const J = new Uint8Array(n * 4);
    for (let i = 0; i < n * 4; i++) J[i] = ji.getComponent(i >> 2, i & 3);
    g.setAttribute("skinIndex", new THREE.BufferAttribute(J, 4));
    g.setAttribute("skinWeight", read("skinWeight", 4));
    g.setIndex(src.index ? Array.from(src.index.array) : null);
    return g;
  }

  /** scalp and hair of a style as they sit under a hat and over a thing on the back (0 = none) */
  hair(style: number, hat: number, back = 0): THREE.BufferGeometry[] {
    const fit = this.fits.hats[two(hat)], name = `hair_${two(style)}`;
    return ["scalp", name].map((n) => {
      const g = this.parts.get(n)!;
      if (!fit && (!back || n === "scalp")) return g;
      const o = g.clone(), pos = o.getAttribute("position").array as Float32Array, nor = o.getAttribute("normal").array as Float32Array;
      // hats.json is in metres, the parts are in the space of the rig, which is scaled
      const k = this.rig.scale.x;
      for (let i = 0; i < pos.length; i++) pos[i]! *= k;
      if (fit) o.setIndex(press(pos, nor, this.tails.get(n)!, g.index!.array, fit, this.fits.skull, fit.slides[two(style)]));
      if (n !== "scalp") drape(pos, back);
      for (let i = 0; i < pos.length; i++) pos[i]! /= k;
      return o;
    });
  }
  /** everything but the face, one geometry */
  body(code: string): THREE.BufferGeometry {
    const c = slots(code);
    return mergeGeometries([...this.hair(c[2]! % 20, c[5]!, c[7]), ...this.worn(c).flatMap((n) => this.parts.get(n) ?? [])])!;
  }
  /** some parts by name as one geometry (tools/3d/sprites.mjs) */
  pick(names: string[]): THREE.BufferGeometry | null {
    const g = names.flatMap((n) => this.parts.get(n) ?? []);
    return g.length ? mergeGeometries(g) : null;
  }
  /** the shared buffers leave the graphics card; the next stage uploads what it needs */
  release() {
    for (const g of this.faces.values()) g.dispose();
    this.atlas?.dispose();
  }
  /** the anonymous shadow: a plain small person */
  plain(): THREE.BufferGeometry {
    return mergeGeometries(["body_0", "outfit_00", "scalp", "hair_05"].flatMap((n) => this.parts.get(n) ?? []))!;
  }
  /** shared by everybody with the same face; never dispose it */
  face(code: string, e: Expression, blink: boolean): THREE.BufferGeometry {
    const x = this.set.expressions[e] ?? this.set.expressions.neutral!;
    const girl = slots(code)[0]! % 2 === 1;
    const eyes = blink && this.set.blinks.includes(x.eyes) ? this.set.blink : x.eyes;
    const key = `${girl}:${eyes}:${x.brows}:${x.mouth}:${x.extra}`;
    let g = this.faces.get(key);
    if (!g) {
      const eye = girl && this.parts.has(`eyes_${eyes}_f`) ? `eyes_${eyes}_f` : `eyes_${eyes}`;
      g = mergeGeometries([eye, `brows_${x.brows}`, `mouth_${x.mouth}`, x.extra ? `extra_${x.extra}` : ""].flatMap((n) => this.parts.get(n) ?? []))!;
      this.faces.set(key, g);
    }
    return g;
  }
  colours(code: string): [number, number] {
    const c = slots(code);
    return [SKINS[c[1]! % SKINS.length]!, HAIRS[c[3]! % HAIRS.length]!];
  }
}
