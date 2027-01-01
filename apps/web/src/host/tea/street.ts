/**
 * The pavement by day: houses, a tree, wires and a motorbike behind and between the two shops (street.glb, tools/3d/tea/street.mjs), tiles, a kerb, the road and the
 * sky. Four draw calls. All of it in the tone of the quiz, a little paler than the shops, and darker towards the top, where the counts are white. With `day` at 0 nothing is drawn: then the
 * stage is the dark one.
 */
import * as THREE from "three";
import { loadIfPresent } from "../../three/avatars";
import { LIGHT } from "../../three/tea/look";

const TINT = new THREE.Color();
/** the light goes with the last customers (`TEA_LAST_MS`), this long */
export const SINK_MS = 7000;
const HEAD = `varying vec3 vP, vN; varying vec4 vC; varying float vY;
uniform vec3 uSun, uAir, uSkyC, uT0, uT1, uKey; uniform float uDay, uOut;
vec4 seen(vec3 c){ c *= mix(1., .44, smoothstep(.3, .9, vY)); return linearToOutputTexel(vec4(c*(.25 + .75*uDay), smoothstep(0., .45, uDay))); }
vec3 tone(float l){ return mix(uT0, uT1, l); }`;
const VERT = `attribute vec4 color; varying vec3 vP, vN; varying vec4 vC; varying float vY;
void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vC = color; gl_Position = projectionMatrix*viewMatrix*w; vY = gl_Position.y/gl_Position.w; }`;
const THINGS = `${HEAD}
void main(){ vec3 N = normalize(vN), own = pow(vC.rgb, vec3(2.2)); float l = dot(vC.rgb, vec3(.3, .59, .11));
  vec3 a = mix(mix(uT0*.5, mix(uT1, vec3(.78), .42), smoothstep(.1, 1., l)), own, vC.a);
  float d = smoothstep(-.3, 1., dot(N, uKey)); vec3 c = a*(uAir*(.62 + .38*N.y) + uSun*d*.85);
  // what is far lies in the air
  c = mix(c, uSkyC, .5*smoothstep(-3.6, -8., vP.z)); gl_FragColor = seen(c); }`;
const GROUND = `${HEAD}
float joint(vec2 q, float w){ vec2 f = abs(fract(q) - .5), a = max(fwidth(q), vec2(1e-4)); vec2 m = smoothstep(.5 - w - a, vec2(.5 - w*.4) + a*.5, f); return max(m.x, m.y); }
void main(){ vec2 p = vP.xz; vec2 q = p/.42; vec2 id = floor(q); float n = fract(sin(dot(id, vec2(12.7, 78.2)))*437.5), far = smoothstep(2., -4., p.y);
  // every second tile a breath darker, in each of them a smaller square
  vec2 s = abs(fract(q) - .5); float in2 = smoothstep(.33, .3, max(s.x, s.y));
  vec3 tile = mix(tone(.72), vec3(.5), .3)*(.86 + .1*n + .1*mod(id.x + id.y, 2.))*(1. - .1*in2); tile *= 1. - .34*joint(q, .03);
  vec3 kerb = mix(tone(.9), vec3(.72), .55)*(1. - .4*joint(vec2(p.x/.9, .5), .012)), road = mix(tone(.12), vec3(.05, .052, .06), .62)*(.94 + .08*fract(sin(dot(floor(p*26.), vec2(7.1, 3.3)))*91.));
  float e = fwidth(p.y); vec3 a = mix(tile, kerb, smoothstep(1.84 - e, 1.84 + e, p.y)); a = mix(a, road*.7, smoothstep(2. - e, 2. + e, p.y)); a = mix(a, road, smoothstep(2.02, 2.16, p.y));
  // the shops stand on it: dark at their feet
  float h = max(abs(abs(p.x) - 2.42 - uOut) - 1.94, max(p.y - .34, -1.6 - p.y)); a *= .5 + .5*smoothstep(-.02, .5, h);
  gl_FragColor = seen(a*(uAir*.95 + uSun*.62)); }`;
const SKY = `${HEAD}
void main(){ gl_FragColor = seen(mix(uSkyC*1.12, uSkyC*.86, smoothstep(3., 7., vP.y))); }`;

export class Street {
  readonly group = new THREE.Group();
  private u = { uSun: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() }, uDay: { value: 0 }, uOut: { value: 0 }, uT0: LIGHT.uT0, uT1: LIGHT.uT1, uKey: { value: new THREE.Vector3(-0.45, 0.72, 0.62).normalize() } };
  /** drawn once, unseen, while the tree still covers the stage: the first light of a match has nothing to set up */
  private warm = 0;
  async load(base = "/3d/tea") {
    const mat = (f: string) => new THREE.ShaderMaterial({ transparent: true, uniforms: this.u, vertexShader: VERT, fragmentShader: f }), flat = (g: THREE.PlaneGeometry) => { g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(16), 4)); return g; };
    const put = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.onAfterRender = () => { this.warm++; }; o.frustumCulled = false; this.group.add(o); return o; };
    put(flat(new THREE.PlaneGeometry(44, 24)), mat(SKY), -12).position.set(0, 4, -9);
    put(flat(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2)), mat(GROUND), -11).position.set(0, -0.004, 1);
    const glb = await loadIfPresent(`${base}/street.glb`);
    glb?.scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.updateWorldMatrix(true, false); const x = put(m.geometry, mat(THINGS), -10); x.matrixAutoUpdate = false; x.matrix.copy(m.matrixWorld); if (m.name === "twice") { const y = put(m.geometry, x.material as THREE.Material, -10); y.matrixAutoUpdate = false; y.matrix.makeScale(-1, 1, 1).multiply(m.matrixWorld); } });
  }
  /** `day` 1 = morning to evening, 0 = the dark stage; `night` = the hour, `out` = how far the shops have moved out */
  set(day: number, sky: THREE.Color, night: number, out: number) {
    this.group.visible = day > 0.001 || this.warm < 4; this.u.uDay.value = day; this.u.uOut.value = out; if (!this.group.visible) return;
    // the morning is golden, noon is white, the evening goes from orange to violet: on the street more than in the shops, whose lamps are on
    const late = Math.max(0, (night - 0.5) / 0.35), eve = Math.min(1, late) ** 2, early = Math.max(0, 1 - night / 0.28);
    this.u.uSun.value.copy(LIGHT.uKeyC.value).multiply(TINT.setRGB(1.2 + 0.1 * eve, 1.16 - 0.34 * eve - 0.1 * early, 1.12 - 0.62 * eve - 0.34 * early)); this.u.uAir.value.copy(LIGHT.uSky.value).multiplyScalar(0.84).lerp(sky, 0.16 + 0.2 * eve);
    // white numbers are read on it: never lighter than a middle tone
    this.u.uSkyC.value.copy(sky).multiplyScalar(0.62 - 0.1 * night);
  }
}
