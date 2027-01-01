/**
 * The picture over somebody's shoulder on the stage of the two shops: a room of the phone (play/station) as a guest of the stage's own renderer. Every other
 * picture it is drawn small into a corner of the canvas, kept, and the stage is drawn over it; what was kept hangs in front of the stage in a black frame.
 * When and whose: host/tea/pov.ts. What the hands do: host/tea/replay.ts.
 */
import * as THREE from "three";
import type { TeaShop } from "@harre/core";
import { TEA_STATIONS } from "@harre/core/modes/tea/rules.js";
import type { AvatarFactory } from "../../three/avatars";
import { LIGHT } from "../../three/tea/look";
import type { Ghost } from "../../play/station/ghost";
import type { World } from "../../play/station/world";
import { Pov, type Who, type Worker } from "../tea/pov";
import type { Replay } from "../tea/replay";

/** pixels of the small picture across, at most; it is twice as high */
const MOST = 340, IN_S = 0.7;
interface Room { who: Who; world: World; ghost: Ghost; replay: Replay; code: string }
export interface Seen { ms: number; len: number; key: string; match: number; clear: boolean; shops: readonly [TeaShop, TeaShop]; people: readonly (readonly (Worker & { code: string; name: string })[])[]; label: (name: string) => string }

export class PovLook {
  private plan = new Pov();
  private key = "";
  private was: readonly [TeaShop, TeaShop] | null = null;
  private room: Room | null = null;
  private building = "";
  private ms = 0;
  private odd = false;
  private owed = 0;
  private k = 0;
  private to: 0 | 1 = 0;
  private tex: THREE.FramebufferTexture | null = null;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private dead = false;
  /** draw calls and triangles of the last small picture, and its ms */
  cost = { calls: 0, triangles: 0, ms: 0 };

  constructor(private re: THREE.WebGLRenderer, private scene: THREE.Scene, private people: AvatarFactory, private el: HTMLElement, private tint: { h: number; c: number }) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: null }, box: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2(1, 1) }, pic: { value: new THREE.Vector4() }, r: { value: 10 } },
      vertexShader: "uniform vec4 box; varying vec2 q; void main(){ q = uv; gl_Position = vec4(box.xy + uv*box.zw, 0., 1.); }",
      fragmentShader: `varying vec2 q; uniform sampler2D map; uniform vec2 px; uniform vec4 pic; uniform float r;
        float edge(vec2 p, vec2 s, float k){ vec2 d = abs(p - s*.5) - s*.5 + k; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - k; }
        void main(){ vec2 p = q*px, i = p - pic.xy; float a = smoothstep(.7, -.7, edge(p, px, r)), b = smoothstep(.7, -.7, edge(i, pic.zw, r*.7));
          gl_FragColor = vec4(mix(vec3(.012), texture2D(map, clamp(i/pic.zw, 0., 1.)).rgb, b), a); }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); this.quad.frustumCulled = false; this.quad.renderOrder = 2000; this.quad.visible = false; scene.add(this.quad);
  }
  /** 0 = the stage as ever, 1 = both shops have made room */
  get open() { const k = this.k; return k * k * (3 - 2 * k); }
  get who() { return this.plan.now; }
  get ready() { return this.room?.who ?? null; }
  private frame = () => this.el.parentElement?.querySelector<HTMLElement>("[data-pov]") ?? null;

  /** null = there is no match to look into: what is seen goes */
  update(dt: number, s: Seen | null) {
    if (s) this.direct(s); else if (this.to) this.leave();
    if (!s && !this.to && this.k === 0 && this.room) this.clear();
    this.k = Math.min(1, Math.max(0, this.k + (this.to ? dt : -dt) / IN_S));
    const box = this.frame(); if (!box) return;
    if (this.k > 0 && this.room) this.draw(dt, box); else if (this.quad.visible) { this.quad.visible = false; box.style.visibility = ""; }
  }
  private leave() { this.to = 0; this.plan.now = null; }
  private direct(s: Seen) {
    this.ms = s.ms;
    if (this.key !== s.key) { this.key = s.key; this.was = null; this.plan.match((s.match % 2) as 0 | 1); if (this.room && this.k === 0) this.clear(); }
    const was = this.was ?? s.shops; this.was = s.shops;
    const r = this.room, n = this.plan.next, ready = !!r && !!n && !this.to && this.k === 0 && r.who.id === n.id;
    if (r) r.replay.hear(s.shops[r.who.side], this.k === 0 && !this.to);
    const say = this.plan.tick(s.ms, s.len, was, s.shops, s.people, ready, !r?.ghost.busy);
    if (say === "out") this.to = 0;
    if (say === "in" && r) {
      // what has just begun is the first thing the hands do
      this.to = 1; const box = this.frame(), p = s.people[r.who.side]![r.who.k]!; r.replay.back(was[r.who.side]); r.replay.hear(s.shops[r.who.side], false);
      if (box) { box.firstElementChild!.textContent = s.label(p.name); box.style.visibility = "visible"; }
    }
    const next = this.plan.next;
    // the first seconds of a match belong to the shutters and the guests
    if (next && s.ms > 6000 && !this.to && this.k === 0 && !this.building && (r?.who.id !== next.id || r.who.k !== next.k)) void this.build(next, s);
  }
  private clear() { const r = this.room; this.room = null; if (r) { r.ghost.stop(); r.replay.desk.dispose(); r.world.dispose(); } }
  /** the room of who comes next, made and drawn once while nobody sees it */
  private async build(who: Who, s: Seen) {
    this.building = who.id; this.clear();
    try {
      const [{ room3d }, { Ghost }, { Replay }] = await Promise.all([import("../../play/station/room3d"), import("../../play/station/ghost"), import("../tea/replay")]), code = s.people[who.side]![who.k]!.code, b = this.size(this.frame());
      // the stage draws its next picture between any two steps
      const turn = () => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
      await turn(); const replay = new Replay({ station: TEA_STATIONS[who.k], clear: s.clear, avatar: code, ...this.tint, ms: () => this.ms }, s.shops[who.side]);
      const world = await room3d(this.el, replay.desk, { lost: () => undefined, guest: { re: this.re, people: this.people, w: b.w, h: b.h } });
      await turn(); await world.open();
      // what a program wants to know is asked one program at a time: all at once in the first picture is a long stop
      for (const p of [...(this.re.info.programs ?? [])]) { if (this.dead) break; const t = performance.now(); p.getUniforms(); p.getAttributes(); if (performance.now() - t > 2) await turn(); }
      await turn();
      if (this.dead) return world.dispose();
      this.room = { who, world, replay, code, ghost: new Ghost(replay.desk, world, replay.brain) }; await turn(); if (this.dead) return;
      if (this.room) { const t = performance.now(); this.small(0.016); this.cost.ms = performance.now() - t; }
    } catch (e) { console.warn("no look over the shoulder", e); this.plan.next = null; this.building = "never"; return; }
    this.building = "";
  }
  private size(box: HTMLElement | null) { const d = this.re.getPixelRatio(), w = Math.round(Math.min(MOST, (box?.offsetWidth || 300) * 0.94 * d)); return { w, h: w * 2 }; }
  /** one small picture in the corner of the canvas, kept in the texture */
  private small(dt: number) {
    const r = this.room!, { w, h } = this.size(this.frame()), re = this.re, d = re.getPixelRatio(), key = LIGHT.uKey.value.clone(), i = re.info.render, before = [i.calls, i.triangles];
    if (!this.tex || this.tex.image.width !== w) { this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(w, h); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.quad.material.uniforms.map!.value = this.tex; }
    r.ghost.tick(dt); r.world.on(dt);
    re.setViewport(0, 0, w / d, h / d); re.setScissor(0, 0, w / d, h / d); re.setScissorTest(true);
    re.render(r.world.scene, r.world.cam);
    re.copyFramebufferToTexture(this.tex, new THREE.Vector2(0, 0));
    re.setScissorTest(false); const c = re.domElement; re.setViewport(0, 0, c.width / d, c.height / d); re.setScissor(0, 0, c.width / d, c.height / d);
    LIGHT.uKey.value.copy(key);
    this.cost.calls = i.calls - before[0]!; this.cost.triangles = i.triangles - before[1]!;
  }
  private draw(dt: number, box: HTMLElement) {
    this.owed += dt; this.odd = !this.odd;
    if (this.odd && dt > 0) { const t = performance.now(); this.small(this.owed); this.cost.ms = performance.now() - t; this.owed = 0; }
    // the frame is the page's: where it stands, and the words on it; it comes up from below
    const W = this.el.clientWidth || 1, H = this.el.clientHeight || 1, w = box.offsetWidth, h = box.offsetHeight, x = box.offsetLeft, y = box.offsetTop + (1 - this.open) * (H - box.offsetTop + 8), u = this.quad.material.uniforms, pad = w * 0.03;
    box.style.transform = `translateY(${(y - box.offsetTop).toFixed(1)}px)`;
    u.box!.value.set((x / W) * 2 - 1, 1 - ((y + h) / H) * 2, (w / W) * 2, (h / H) * 2); u.px!.value.set(w, h); u.pic!.value.set(pad, pad, w - pad * 2, (w - pad * 2) * 2); u.r!.value = w * 0.075;
    this.quad.visible = true;
  }
  /** numbers for the tools */
  probe() { return { now: this.plan.now, next: this.plan.next, ready: this.ready?.id ?? null, k: this.k, cost: this.cost, asks: !!this.room?.replay.desk.gate, sold: this.room?.replay.shop().sold ?? null }; }
  dispose() { this.dead = true; this.clear(); this.tex?.dispose(); this.scene.remove(this.quad); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
