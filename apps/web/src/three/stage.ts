/**
 * The 3D stage every screen uses: renderer, light, a floating toy base in the sky, the frame loop, a quality governor
 * that only acts at cuts, and `?perf` counters. Contents (map, avatars, effects) are added by the caller.
 */
import * as THREE from "three";
import { EDGE, lights, releaseRamps } from "./look";
import { Director } from "./camera";

export interface StageOptions {
  /** called when the GPU context is lost for good: show the 2D version */
  onLost?: () => void;
  perf?: boolean;
  /** centre and half width of the lit area */
  area?: { x: number; z: number; size: number };
  /** no sky and no cast shadows: the page's own ground shows through */
  clear?: boolean;
  /** cast shadows on a clear stage too (something in the scene must catch them) */
  shadows?: boolean;
  /** an indoor set: this colour instead of a sky, blob shadows instead of cast ones */
  room?: string;
  /** the hour before sunset: low warm light, long shadows, an apricot sky */
  golden?: boolean;
  /** a weak machine: starts at a low resolution */
  weak?: boolean;
  /** once, after some seconds below 25 pictures a second */
  onSlow?: () => void;
}

export const hasWebGL2 = (): boolean => {
  try {
    const c = document.createElement("canvas");
    const g = c.getContext("webgl2");
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!g;
  } catch {
    return false;
  }
};

/** Quality steps: pixel ratio cap and shadow map size first; at the very end a crowd is posed on every 2nd or 3rd frame. People and geometry never drop. */
const LEVELS = [
  { dpr: 1.75, shadow: 2048 },
  { dpr: 1.35, shadow: 2048 },
  { dpr: 1, shadow: 2048 },
  { dpr: 0.85, shadow: 1024 },
  { dpr: 0.7, shadow: 1024 },
  { dpr: 0.7, shadow: 1024, every: 2 },
  { dpr: 0.6, shadow: 1024, every: 3 },
] as readonly { dpr: number; shadow: number; every?: number }[];

/** so long below 25 fps, and the machine counts as weak */
const SLOW_S = 5;
/** seconds a new scene runs before a pause stops it */
const HALT_S = 1.5;

export class Stage3D {
  /** speed of every stage's clock: slow motion and pause on /cine.html */
  static rate = 1;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.25, 110);
  readonly director: Director;
  readonly renderer: THREE.WebGLRenderer;
  readonly sun: THREE.DirectionalLight;
  /** seconds of stage time; stops with the loop */
  time = 0;
  /** milliseconds per frame, smoothed */
  frameMs = 16;
  private raf = 0;
  private last = 0;
  private hooks = new Set<(dt: number, t: number) => void>();
  private level: number;
  private calm = 0;
  /** seconds in a row below 25 fps */
  private slow = 0;
  private busy = 0;
  private ro: ResizeObserver;
  private el: HTMLElement;
  private perf: HTMLElement | null = null;
  private dead = false;
  private drawn = false;
  private sky: THREE.Mesh | null = null;
  private fill: THREE.HemisphereLight;
  private day: [number, number];
  private active = true;

  constructor(el: HTMLElement, private opt: StageOptions = {}) {
    this.el = el;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!opt.clear, powerPreference: "high-performance", stencil: false }));
    const cast = (!opt.clear && !opt.room) || !!opt.shadows;
    r.shadowMap.enabled = cast;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // the palette is the design: nothing bends it
    r.info.autoReset = false;
    const canvas = r.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (!this.dead) opt.onLost?.();
    });
    const a = opt.area ?? { x: 0.4, z: 0, size: 12.5 };
    const l = lights(a.size, a.x, a.z);
    this.sun = l.sun;
    l.sun.castShadow = cast;
    if (opt.golden) {
      l.sun.color.set(0xffc98f);
      l.sun.intensity = 2.7;
      l.sun.position.set(a.x - 15, 9.5, a.z + 11);
      l.fill.color.set(0xffdcc4);
      l.fill.groundColor.set(0xe9a57c);
      l.fill.intensity = 1.6;
    }
    this.fill = l.fill;
    this.day = [l.sun.intensity, l.fill.intensity];
    this.scene.add(l.sun, l.sun.target, l.fill);
    if (opt.room) this.scene.background = new THREE.Color(opt.room);
    else if (!opt.clear) this.scene.add((this.sky = sky(opt.golden)));
    this.director = new Director(this.camera);
    // start in the middle: strong machines climb, weak ones step down, both at the next cut
    this.level = opt.weak ? 4 : (navigator.hardwareConcurrency || 4) >= 8 ? 1 : 2;
    this.applyLevel();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.director.onCut = () => this.govern();
    if (opt.perf) {
      this.perf = document.createElement("pre");
      this.perf.style.cssText = "position:absolute;left:8px;bottom:8px;margin:0;padding:6px 10px;border-radius:8px;background:#fff;color:#222;font:12px/1.4 ui-monospace,monospace;z-index:50;pointer-events:none";
      el.append(this.perf);
    }
    document.addEventListener("visibilitychange", this.vis);
    this.start();
  }

  private vis = () => (document.hidden ? this.pause() : this.start());
  private start() {
    if (this.raf || this.dead || document.hidden || !this.active) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private pause() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  /** false = nothing moves: the last frame stays, no work is done */
  run(on: boolean) {
    this.active = on;
    if (on) this.start();
    else this.pause();
  }
  each(f: (dt: number, t: number) => void): () => void {
    this.hooks.add(f);
    return () => this.hooks.delete(f);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // the first frame's timestamp can be older than the moment the loop was started
    const raw = Math.max(0, now - this.last);
    this.last = now;
    // a pause: the picture stands. A scene built in the middle of one first finds its places
    if (this.time > HALT_S && document.documentElement.dataset.halt !== undefined) return this.render();
    this.step(Math.min(raw / 1000, 0.1) * Stage3D.rate);
    this.frameMs += (Math.min(raw, 400) - this.frameMs) * 0.06;
    this.slow = this.frameMs > 40 ? this.slow + raw / 1000 : 0;
    if (this.slow > SLOW_S) (this.slow = -Infinity), this.opt.onSlow?.();
    if (this.frameMs > 21) this.busy += raw / 1000;
    else if (this.frameMs < 14) this.calm += raw / 1000;
  };
  /** one frame by hand (tools and tests) */
  step(dt: number) {
    this.time += dt;
    for (const f of this.hooks) f(dt, this.time);
    this.director.update(dt);
    this.render();
  }
  render() {
    const i = this.renderer.info;
    i.reset();
    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
    if (this.perf) this.perf.textContent = `${(1000 / this.frameMs).toFixed(0)} fps  ${this.frameMs.toFixed(1)} ms\ncalls ${i.render.calls}  triangles ${(i.render.triangles / 1000).toFixed(0)}k\nquality ${this.level}  dpr ${this.renderer.getPixelRatio().toFixed(2)}`;
  }
  counters() {
    const i = this.renderer.info.render;
    const m = this.renderer.info.memory;
    return { calls: i.calls, triangles: i.triangles, ms: this.frameMs, level: this.level, geometries: m.geometries, textures: m.textures };
  }

  /** How much of the day is there: 1 = as ever, 0 = night, when a low lamp from behind draws nothing but the edges of people. Nobody is painted dark, the light is missing. */
  mood(k: number, edge = 1) {
    this.sun.intensity = this.day[0] * k;
    this.fill.intensity = this.day[1] * (0.03 + 0.97 * k);
    if (this.sky) (this.sky.material as THREE.ShaderMaterial).uniforms.day!.value = k;
    EDGE.uEdge.value.set(0xbcd0ff).multiplyScalar(2.6 * edge * (1 - k));
  }

  /** how often a crowd's bodies should be posed at this quality: every n-th frame */
  get every() {
    return LEVELS[this.level]!.every ?? 1;
  }
  /** the machine cannot keep up and something could still give way */
  get late() {
    return this.busy > 4 && this.busy > this.calm && this.level < LEVELS.length - 1;
  }

  /** Only at cuts and phase changes, and only after a few seconds of evidence: no visible pumping. */
  govern() {
    let l = this.level;
    if (this.busy > 2.5 && this.busy > this.calm) l = Math.min(LEVELS.length - 1, l + (this.frameMs > 34 ? 2 : 1));
    else if (this.calm > 12 && this.busy < 0.5) l = Math.max(0, l - 1);
    else return;
    this.busy = this.calm = 0;
    if (l === this.level) return;
    this.level = l;
    this.applyLevel();
    this.resize();
  }
  /** fixed quality for screenshots and tests */
  setLevel(l: number) {
    this.level = l;
    this.busy = this.calm = 0;
    this.applyLevel();
    this.resize();
  }
  private applyLevel() {
    const q = LEVELS[this.level]!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr));
    const s = this.sun.shadow;
    if (s.mapSize.x !== q.shadow) {
      s.mapSize.set(q.shadow, q.shadow);
      s.map?.dispose();
      s.map = null;
    }
  }
  private resize() {
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.director.resize(w, h);
    if (this.drawn && !this.raf) this.render();
  }
  get size() {
    return { w: this.el.clientWidth || 1, h: this.el.clientHeight || 1 };
  }

  dispose() {
    this.dead = true;
    EDGE.uEdge.value.set(0);
    this.pause();
    document.removeEventListener("visibilitychange", this.vis);
    this.ro.disconnect();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
      }
    });
    releaseRamps();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.perf?.remove();
  }
}

/** Sky: pale blue above, warm cream below the floating base; in the golden hour dusty blue over apricot. One draw call. */
function sky(golden = false): THREE.Mesh {
  const [top, mid, low] = golden ? [[0.52, 0.62, 0.84], [1, 0.8, 0.58], [1, 0.72, 0.48]] : [[0.5, 0.78, 0.95], [0.78, 0.92, 0.98], [0.99, 0.94, 0.84]];
  const m = new THREE.ShaderMaterial({
    uniforms: { top: { value: top }, mid: { value: mid }, low: { value: low }, rise: { value: golden ? 0.42 : 0.7 }, day: { value: 1 } },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }",
    fragmentShader: /* glsl */ `
      varying vec3 d;
      uniform vec3 top, mid, low;
      uniform float rise, day;
      void main(){
        vec3 n = normalize( d );
        vec3 c = mix( mid, top, smoothstep( 0.0, rise, n.y ) );
        c = mix( c, low, smoothstep( 0.05, -0.75, n.y ) );
        gl_FragColor = vec4( c * mix( vec3( 0.045, 0.06, 0.12 ), vec3( 1.0 ), day ), 1.0 );
      }`,
  });
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m);
  s.frustumCulled = false;
  s.renderOrder = 1000;
  return s;
}
