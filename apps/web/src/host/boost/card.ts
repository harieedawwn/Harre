/**
 * The ×2 / ×3 / ×4 card: one enamelled metal card flies in back first, turns to the room and shows its number. No words.
 * Everything is a pure function of time (`pose`), so any frame can be rendered alone: tests, stills for the phone, the flip itself.
 * Loaded lazily, host only. Colours: ×2 blue, ×3 violet, ×4 red.
 */
import * as THREE from "three";

export type Boost = 2 | 3 | 4;
export const BOOST_SECS = 3;
const TINT: Record<Boost, { deep: string; mid: string; lit: string; ground: string; floor: string }> = {
  2: { deep: "#04163f", mid: "#0b46b8", lit: "#5fb0ff", ground: "#0c2f74", floor: "#030a1c" },
  3: { deep: "#1c0a3a", mid: "#5a24a8", lit: "#c79bff", ground: "#3d1c78", floor: "#0c0519" },
  4: { deep: "#38030a", mid: "#b30d20", lit: "#ff8a78", ground: "#7a0d1c", floor: "#180306" },
};
const W = 2.5, H = 3.5, R = 0.24, D = 0.075, PX = 1024, PY = 1434;

const canvas = (w = PX, h = PY) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const rr = (g: CanvasRenderingContext2D, inset: number, r: number) => {
  g.beginPath();
  g.roundRect(inset, inset, PX - inset * 2, PY - inset * 2, r);
};
/** engine-turned lines, like a watch dial: they only show when light runs over them */
function guilloche(g: CanvasRenderingContext2D, rays: number, waves: number, depth: number) {
  const cx = PX / 2, cy = PY / 2;
  for (let k = 0; k < rays; k++) {
    g.beginPath();
    for (let i = 0; i <= 220; i++) {
      const u = i / 220, rad = 60 + u * 900, a = (k / rays) * Math.PI * 2 + depth * Math.sin(u * waves);
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
}
/** height picture → tangent-space normals */
function normals(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = src.width, h = src.height, s = src.getContext("2d")!.getImageData(0, 0, w, h).data;
  const out = canvas(w, h), g = out.getContext("2d")!, im = g.createImageData(w, h), d = im.data;
  const at = (x: number, y: number) => s[4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)))]! / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), o = 4 * (y * w + x);
      d[o] = (nx / l + 1) * 127.5; d[o + 1] = (ny / l + 1) * 127.5; d[o + 2] = (1 / l + 1) * 127.5; d[o + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return out;
}

function faceMaterial(n: Boost, front: boolean): THREE.MeshPhysicalMaterial {
  const c = TINT[n];
  const numeral = (g: CanvasRenderingContext2D) => {
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.font = `900 820px Archivo, "Arial Black", sans-serif`;
    if ("fontStretch" in g) (g as unknown as { fontStretch: string }).fontStretch = "normal";
    const x = g.measureText("×").width, num = g.measureText(String(n)).width, gap = -30, small = 0.62;
    const total = x * small + gap + num, left = PX / 2 - total / 2, base = PY / 2 + 292;
    g.save();
    g.textAlign = "left";
    g.fillText(String(n), left + x * small + gap, base);
    g.translate(left, base - 60);
    g.scale(small, small);
    g.fillText("×", 0, 0);
    g.restore();
  };
  const mark = (g: CanvasRenderingContext2D) => {
    // back: n nested lozenges, so the pattern itself counts
    for (let i = 0; i < n; i++) {
      const s = 300 - i * 74;
      g.beginPath();
      g.moveTo(PX / 2, PY / 2 - s * 1.32); g.lineTo(PX / 2 + s, PY / 2); g.lineTo(PX / 2, PY / 2 + s * 1.32); g.lineTo(PX / 2 - s, PY / 2);
      g.closePath();
      g.stroke();
    }
  };
  const metalParts = (g: CanvasRenderingContext2D) => {
    g.lineWidth = 9; rr(g, 52, 62); g.stroke();
    g.lineWidth = 3; rr(g, 74, 46); g.stroke();
    if (front) numeral(g);
    else { g.lineWidth = 20; g.lineJoin = "miter"; mark(g); }
  };
  // colour
  const col = canvas(), g = col.getContext("2d")!;
  const grad = g.createRadialGradient(PX * 0.5, PY * 0.42, 60, PX * 0.5, PY * 0.5, PY * 0.72);
  grad.addColorStop(0, c.mid); grad.addColorStop(1, c.deep);
  g.fillStyle = grad; g.fillRect(0, 0, PX, PY);
  g.strokeStyle = c.lit; g.globalAlpha = 0.16; g.lineWidth = 1.6;
  guilloche(g, 120, front ? 7 : 11, front ? 0.5 : 0.34); guilloche(g, 120, front ? 7 : 11, front ? -0.5 : -0.34);
  g.globalAlpha = 1; g.fillStyle = g.strokeStyle = "#f3f1ec"; metalParts(g);
  // roughness (g) and metalness (b)
  const orm = canvas(), o = orm.getContext("2d")!;
  o.fillStyle = "rgb(0,92,190)"; o.fillRect(0, 0, PX, PY);
  o.fillStyle = o.strokeStyle = "rgb(0,44,255)"; metalParts(o);
  // height: fine lines low, number high with soft shoulders
  const hi = canvas(), q = hi.getContext("2d")!;
  q.fillStyle = "#383838"; q.fillRect(0, 0, PX, PY);
  q.strokeStyle = "#565656"; q.lineWidth = 2.4;
  guilloche(q, 120, front ? 7 : 11, front ? 0.5 : 0.34); guilloche(q, 120, front ? 7 : 11, front ? -0.5 : -0.34);
  for (const [blur, a] of [[14, 0.5], [7, 0.7], [2.5, 1]] as const) {
    q.filter = `blur(${blur}px)`; q.globalAlpha = a; q.fillStyle = q.strokeStyle = blur > 10 ? "#8a8a8a" : blur > 5 ? "#c4c4c4" : "#ffffff"; metalParts(q);
  }
  const tex = (cv: HTMLCanvasElement, srgb = false) => {
    const t = new THREE.CanvasTexture(cv);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const m = tex(orm);
  return new THREE.MeshPhysicalMaterial({
    map: tex(col, true), roughnessMap: m, metalnessMap: m, roughness: 1, metalness: 1,
    normalMap: tex(normals(hi, 5)), normalScale: new THREE.Vector2(0.9, 0.9),
    clearcoat: 1, clearcoatRoughness: 0.06, iridescence: front ? 0.25 : 0.4, iridescenceIOR: 1.6, envMapIntensity: 1.25,
  });
}

const shape = () => {
  const s = new THREE.Shape(), x = -W / 2, y = -H / 2;
  s.moveTo(x + R, y); s.lineTo(x + W - R, y); s.quadraticCurveTo(x + W, y, x + W, y + R);
  s.lineTo(x + W, y + H - R); s.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
  s.lineTo(x + R, y + H); s.quadraticCurveTo(x, y + H, x, y + H - R); s.lineTo(x, y + R); s.quadraticCurveTo(x, y, x + R, y);
  return s;
};
/** flat sheet whose normals bulge a little, so reflections roll across it instead of blinking on and off */
function sheet(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(W, H, 1, 1);
  const f = new THREE.ShapeGeometry(shape(), 16);
  g.dispose();
  const p = f.attributes.position!, uv = f.attributes.uv!, nn = f.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
    v.set(p.getX(i) * 0.1, p.getY(i) * 0.1, 1).normalize();
    nn.setXYZ(i, v.x, v.y, v.z);
  }
  return f;
}

/** a dark studio with a few long softboxes: this is what makes metal look expensive */
function studio(r: THREE.WebGLRenderer, n: Boost): THREE.Texture {
  const s = new THREE.Scene();
  s.background = new THREE.Color(TINT[n].floor).multiplyScalar(0.7);
  const box = (x: number, y: number, z: number, w: number, h: number, power: number, tint = "#ffffff") => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(-5, 3, 4, 1.2, 9, 9); box(5.5, 1, 3, 0.7, 8, 7); box(0, 7, 2, 9, 1.4, 6); box(1.5, -6, 3, 7, 1, 1.6, TINT[n].lit);
  box(-2.2, 2.6, 8, 5, 4.4, 1.5); box(2.6, -1.4, 8, 3.4, 3, 0.75); box(-1.2, 1.5, 7.6, 0.45, 7, 4); box(4, 4, -5, 4, 6, 3, TINT[n].lit); box(-6, -2, -3, 3, 6, 2.4, TINT[n].lit);
  const pm = new THREE.PMREMGenerator(r), t = pm.fromScene(s, 0.012).texture;
  pm.dispose();
  return t;
}

const cl = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-9 * x));
const inOut = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const outBack = (x: number, k = 1.4) => 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
const mix = (a: number, b: number, x: number) => a + (b - a) * x;

/** seconds → where the card is. The number faces the room from about 1.45 s; higher boosts turn more often. */
export function pose(n: Boost, t: number) {
  const come = outExpo(seg(t, 0.05, 0.75)), wind = inOut(seg(t, 0.62, 0.98)), flip = seg(t, 0.92, 1.5), land = outBack(seg(t, 1.36, 1.72), 2.2), go = seg(t, 2.62, BOOST_SECS) ** 3;
  const turns = (n - 1) * 2 - 1; // half turns: 1, 3, 5, always ending on the front
  const f = 1 - (1 - flip) ** 2.4;
  const idle = seg(t, 1.5, 2.1);
  return {
    x: mix(1.6, 0, come) * (1 - wind * 0.2), y: mix(-5.4, 0, come) - go * 0.3,
    z: mix(-6, -0.5, come) - wind * 0.5 * (1 - flip) + (flip > 0 ? mix(0, 0.75, land) * seg(t, 1.36, 1.4) : 0) + go * 6.2,
    ry: Math.PI + mix(-1.5, -0.3, come) - wind * 0.42 * (1 - f) + f * (turns * Math.PI + 0.3) + Math.sin((t - 1.5) * 2.1) * 0.17 * idle * (1 - go),
    rx: mix(0.9, 0.12, come) * (1 - f) - Math.sin((t - 1.5) * 1.7) * 0.06 * idle, rz: mix(-0.5, -0.09, come) * (1 - f) + go * -0.25,
    light: seg(t, 0, 0.4) * (0.55 + 0.45 * outExpo(seg(t, 1.3, 1.6))), hit: t > 1.4 ? Math.exp(-(t - 1.4) * 5.5) : 0, out: seg(t, 2.8, BOOST_SECS),
  };
}

export interface BoostCard {
  render(t: number): void;
  resize(): void;
  dispose(): void;
}
/** `ground: false` leaves the card on a transparent picture (phone stills) */
export async function createCard(cv: HTMLCanvasElement, n: Boost, opt: { ground?: boolean } = {}): Promise<BoostCard> {
  await document.fonts?.load("900 100px Archivo", "×234").catch(() => []);
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60);
  const env = studio(r, n);
  scene.environment = env;
  const card = new THREE.Group();
  const edge = new THREE.ExtrudeGeometry(shape(), { depth: D, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 4, curveSegments: 16 }).translate(0, 0, -D / 2);
  const rim = new THREE.MeshPhysicalMaterial({ color: "#e9e4da", metalness: 1, roughness: 0.16, envMapIntensity: 1.3 });
  const front = new THREE.Mesh(sheet(), faceMaterial(n, true)), back = new THREE.Mesh(sheet(), faceMaterial(n, false));
  front.position.z = D / 2 + 0.0235;
  back.position.z = -front.position.z;
  back.rotation.y = Math.PI;
  card.add(new THREE.Mesh(edge, rim), front, back);
  scene.add(card);
  const key = new THREE.DirectionalLight("#ffffff", 1.6);
  key.position.set(-2, 4, 6);
  scene.add(key);
  // one pool of coloured light on the wall behind; the only background there is
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), new THREE.ShaderMaterial({
    depthWrite: false, toneMapped: false,
    uniforms: { a: { value: new THREE.Color(TINT[n].ground) }, b: { value: new THREE.Color(TINT[n].floor) }, k: { value: 0 } },
    vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "uniform vec3 a,b;uniform float k;varying vec2 p;float h(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}void main(){float d=length(p*vec2(.075,.12));float g=exp(-d*d*1.6)*k;gl_FragColor=vec4(mix(b,a,g),1.);\n#include <colorspace_fragment>\ngl_FragColor.rgb+=(h(gl_FragCoord.xy)-.5)/200.;}",
  }));
  wall.position.z = -9;
  if (opt.ground !== false) scene.add(wall);
  const resize = () => {
    const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  resize();
  return {
    resize,
    render(t) {
      const p = pose(n, t);
      card.position.set(p.x, p.y, p.z);
      card.rotation.set(p.rx, p.ry, p.rz);
      wall.material.uniforms.k!.value = p.light + p.hit * 0.45;
      const s = p.hit * 0.035 * (n - 1);
      cam.position.set(Math.sin(t * 71) * s, Math.cos(t * 83) * s, 8.6);
      cam.lookAt(0, 0, 0);
      r.render(scene, cam);
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshPhysicalMaterial | undefined;
        if (mat) { mat.map?.dispose(); mat.normalMap?.dispose(); mat.roughnessMap?.dispose(); mat.dispose(); }
      });
      env.dispose();
      r.dispose();
    },
  };
}
