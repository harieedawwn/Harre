/** Hide-and-seek in the dark: pairs of eyes in the places where somebody may be, all alike, and the torch that finds them. */
import * as THREE from "three";
import { Beam } from "./cine/look";

/** One draw call. Every pair is the same size, colour and distance; when it blinks says nothing (its number and the clock). A patch of deeper shade lies round it: the dark of the place. */
export class Eyes {
  readonly mesh: THREE.InstancedMesh;
  private on: THREE.InstancedBufferAttribute;
  private wide: THREE.InstancedBufferAttribute;
  private goal: { on: number; wide: number }[];
  private u = { uT: { value: 0 }, uTo: { value: new THREE.Vector3() }, uNear: { value: 0 } };
  constructor(readonly max = 60) {
    const g = new THREE.PlaneGeometry(1, 1), n = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * k), k);
    this.on = n(1);
    this.wide = n(1);
    const id = n(1);
    for (let i = 0; i < max; i++) id.setX(i, i);
    g.setAttribute("aOn", this.on);
    g.setAttribute("aWide", this.wide);
    g.setAttribute("aId", id);
    this.goal = Array.from({ length: max }, () => ({ on: 0, wide: 0 }));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute float aOn, aWide, aId; uniform float uT, uNear; uniform vec3 uTo; varying vec2 q; varying float on, wide, shut; varying vec2 look;
        float h( float n ){ return fract( sin( n * 127.1 ) * 43758.5453 ); }
        void main(){ q = uv * 2.0 - 1.0; on = aOn; wide = aWide;
          vec4 c = viewMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 );
          vec3 to = ( viewMatrix * vec4( uTo, 1.0 ) ).xyz - c.xyz; look = clamp( to.xy / 3.0, -1.0, 1.0 );
          // each its own rhythm: every 2 to 5 seconds, now and then twice
          float p = 2.2 + 2.6 * h( aId + 1.0 ), t = mod( uT + 9.0 * h( aId + 7.0 ), p ), two = step( 0.72, h( floor( ( uT + 9.0 * h( aId + 7.0 ) ) / p ) + aId ) );
          shut = max( 1.0 - smoothstep( 0.0, 0.07, abs( t - 0.12 ) ), two * ( 1.0 - smoothstep( 0.0, 0.06, abs( t - 0.42 ) ) ) ) * ( 1.0 - wide );
          // seen in front of the thing they hide behind, as large as they are there
          float k = 1.0 - uNear / max( 0.5, length( c.xyz ) ); c.xyz *= k;
          c.xy += position.xy * 0.98 * k; gl_Position = projectionMatrix * c; }`,
      fragmentShader: /* glsl */ `varying vec2 q; varying float on, wide, shut; varying vec2 look;
        void main(){ float open = on * ( 1.0 - shut );
          vec2 p = q; p.x = abs( p.x ) - 0.185; vec2 r = vec2( 0.112, 0.152 ) * ( 1.0 + 0.32 * wide ); r.y *= max( 0.06, open );
          float d = length( p / r ), aa = fwidth( d ) + 0.02, eye = 1.0 - smoothstep( 1.0 - aa, 1.0 + aa, d );
          vec2 w = vec2( q.x < 0.0 ? -1.0 : 1.0, 1.0 ); vec2 b = p - vec2( look.x * 0.035 * w.x, look.y * 0.045 );
          float ball = 1.0 - smoothstep( 0.9, 1.1, length( b / ( vec2( 0.058, 0.076 ) * ( 1.0 - 0.2 * wide ) ) ) );
          float glint = 1.0 - smoothstep( 0.7, 1.2, length( ( b - vec2( -0.02 * w.x, 0.03 ) ) / 0.024 ) );
          float shade = 0.62 * on * pow( 1.0 - smoothstep( 0.0, 1.0, length( q * vec2( 1.0, 1.15 ) ) ), 1.4 );
          vec3 c = mix( vec3( 1.0, 0.96, 0.84 ), vec3( 0.02, 0.02, 0.05 ), ball ); c = mix( c, vec3( 1.0 ), glint );
          float e = eye * step( 0.02, on ); gl_FragColor = vec4( mix( vec3( 0.012, 0.014, 0.035 ), c, e ), max( shade, e ) );\n#include <colorspace_fragment>\n}`,
    }), max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }
  /** pairs at these places (eye height); `near` = metres they are moved toward the lens */
  put(at: readonly { x: number; y: number; z: number }[], near: number) {
    this.u.uNear.value = near;
    const m = new THREE.Matrix4();
    at.forEach((p, i) => this.mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    this.mesh.count = at.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.goal.forEach((g, i) => { g.on = g.wide = 0; this.on.setX(i, 0); this.wide.setX(i, 0); });
    this.on.needsUpdate = this.wide.needsUpdate = true;
  }
  at(i: number, into: THREE.Vector3): THREE.Vector3 {
    const e = this.mesh.instanceMatrix.array;
    return into.set(e[i * 16 + 12]!, e[i * 16 + 13]!, e[i * 16 + 14]!);
  }
  get count() { return this.mesh.count; }
  seen(i: number) { return i < this.mesh.count && this.goal[i]!.on > 0; }
  show(i: number, on: boolean, now = false) {
    const g = this.goal[i];
    if (!g) return;
    g.on = on ? 1 : 0;
    if (!on) g.wide = 0;
    if (now) this.on.setX(i, g.on), (this.on.needsUpdate = true);
  }
  /** found: wide open, no more blinking */
  stare(i: number, on = true) {
    if (this.goal[i]) this.goal[i]!.wide = on ? 1 : 0;
  }
  /** `to` = what all of them look at */
  update(dt: number, to: THREE.Vector3) {
    this.u.uT.value += dt;
    this.u.uTo.value.lerp(to, 1 - Math.exp(-4 * dt));
    const k = 1 - Math.exp(-14 * dt);
    for (let i = 0; i < this.mesh.count; i++) {
      const g = this.goal[i]!, a = this.on.getX(i), b = this.wide.getX(i);
      if (Math.abs(a - g.on) > 0.002) this.on.setX(i, a + (g.on - a) * k), (this.on.needsUpdate = true);
      if (Math.abs(b - g.wide) > 0.002) this.wide.setX(i, b + (g.wide - b) * k), (this.wide.needsUpdate = true);
    }
  }
}

const WARM = new THREE.Color(0xffe2b0);
/** The seeker's torch: a pool of light on whatever it points at and the cone in the air. */
export class Torch {
  readonly group = new THREE.Group();
  private light = new THREE.SpotLight(WARM, 0, 0, 0.3, 0.55, 0);
  private beam = new Beam(new THREE.Vector3(), new THREE.Vector3(0, 0, 3.2), 0.05, 0.86, WARM);
  private to = new THREE.Vector3();
  private from = new THREE.Vector3();
  private on = 0;
  private t = 0;
  constructor() {
    this.group.add(this.light, this.light.target, this.beam.mesh);
    this.beam.mesh.visible = false;
  }
  /** shows the cone while the shaders are made ready */
  warm(on: boolean) {
    this.beam.mesh.visible = on;
  }
  /** straight there, without swinging over */
  snap(from: THREE.Vector3, to: THREE.Vector3) {
    this.from.copy(from);
    this.to.copy(to);
  }
  /** `on` 0 … 1 */
  update(dt: number, from: THREE.Vector3, to: THREE.Vector3, on: number) {
    this.t += dt;
    this.on += (on - this.on) * (1 - Math.exp(-9 * dt));
    // the lamp itself always stays in the scene: one lamp more or less, and every material would be made anew
    this.beam.mesh.visible = this.on > 0.01;
    this.from.lerp(from, 1 - Math.exp(-22 * dt));
    this.to.lerp(to, 1 - Math.exp(-7 * dt));
    this.light.position.copy(this.from);
    this.light.target.position.copy(this.to);
    // close by the cone opens, so that all of a person stands in it
    const d = Math.max(0.3, this.from.distanceTo(this.to));
    this.light.angle = Math.min(0.72, Math.max(0.27, Math.atan(0.8 / d)));
    this.light.intensity = 5.2 * this.on;
    this.beam.aim(this.from, this.to);
    this.beam.mesh.scale.set(1, Math.max(0.2, d / 3.2), 1);
    this.beam.set(0.5 * this.on, this.t);
  }
}
