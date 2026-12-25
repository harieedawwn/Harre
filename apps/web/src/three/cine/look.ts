/** Materials and air of the scenes: real light instead of the bright toy light of the class rooms. Dark is where no lamp reaches, never a colour painted on people. */
import * as THREE from "three";

/** the film curve every material of a scene ends in: deep but never empty blacks with a breath of the quiz's hue, a soft shoulder, skin that keeps its colour */
const CURVE = /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float l = max( color.r, max( color.g, color.b ) ) + 1e-5;
  float m = ( l * ( 2.2 * l + 0.05 ) ) / ( l * ( 2.05 * l + 0.62 ) + 0.13 );
  vec3 c = color * ( m / l );
  // the brightest parts lose a little colour, as on film
  return clamp( mix( c, vec3( m ), 0.22 * smoothstep( 0.75, 1.1, m ) ), 0.0, 1.0 );
}`;
const PLAIN = "vec3 CustomToneMapping( vec3 color ) { return color; }";
export function filmCurve(r: THREE.WebGLRenderer, exposure = 1) {
  const c = THREE.ShaderChunk as unknown as Record<string, string>;
  if (c.tonemapping_pars_fragment!.includes(PLAIN)) c.tonemapping_pars_fragment = c.tonemapping_pars_fragment!.replace(PLAIN, CURVE);
  r.toneMapping = THREE.CustomToneMapping;
  r.toneMappingExposure = exposure;
}

/** lamps behind somebody: where they stand (a direction in the room) and how bright they are now; shared by all figures of a scene */
export interface Edge { dirs: THREE.Vector3[]; now: THREE.Color[] }
/** A figure in real light: vinyl with a soft shine; the eyes are glossy and catch the lamp the moment it opens. Same vertex mask as `vinylMaterial`. */
export function figureMaterial(atlas: THREE.Texture | null, skin: number, hair: number, edge: Edge): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: atlas, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.5, metalness: 0, dithering: true });
  const u = { uSkin: { value: new THREE.Color(skin) }, uHair: { value: new THREE.Color(hair) }, uDir: { value: edge.dirs }, uNow: { value: edge.now } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 mask;\nvarying vec3 vMask;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = mask;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMask;\nuniform vec3 uSkin;\nuniform vec3 uHair;\nuniform vec3 uDir[ 2 ];\nuniform vec3 uNow[ 2 ];")
      // light from behind runs a little way round soft things: hair, cloth and cheeks glow in their own colour along the edge
      .replace("#include <opaque_fragment>", /* glsl */ `{
        float f = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        for ( int i = 0; i < 2; i++ ) {
          float l = smoothstep( -0.25, 0.75, dot( normal, normalize( ( viewMatrix * vec4( uDir[ i ], 0.0 ) ).xyz ) ) );
          outgoingLight += uNow[ i ] * ( diffuseColor.rgb * 1.1 + 0.07 ) * l * ( 0.1 + 0.9 * f * f );
        }
      }
      #include <opaque_fragment>`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= mix( vec3( 1.0 ), uSkin, vMask.r ) * mix( vec3( 1.0 ), uHair, vMask.g );")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix( mix( roughness, 0.36, vMask.g ), 0.12, step( 0.5, vMask.b ) );");
  };
  m.customProgramCacheKey = () => "cine-figure";
  return m;
}

/** half the width and depth of the crate somebody sits on (host/live/cine.ts), with a breath of air */
export const CRATE = { x: 0.232, z: 0.184 };
/**
 * The same with cloth that gives way: hems and skirts (`out` = away from the body, from `drapes`) are pushed in front of the legs instead of letting them through.
 * `seat` = the crate under somebody: x, height of its top, z, and 1 + how much they sit (0 = there is none). Who sits has their skirt laid over the
 * thighs and hanging from the knees, and nothing goes into the wood. tools/3d/cine/check.mjs has the same sums.
 */
export function drape<M extends THREE.Material>(m: M, legs: THREE.Vector3[], seat: THREE.Vector4): M {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uLegs = { value: legs };
    s.uniforms.uSeat = { value: seat };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", /* glsl */ `#include <common>
attribute vec3 out3;
uniform vec3 uLegs[ 8 ];
uniform vec4 uSeat;
// a point of the cloth, r = where it hangs on somebody who stands, on the leg from i on; f = what was its front
vec3 onLeg( int i, vec3 r, vec3 X, out vec3 f ) {
  // from the knee on it falls straight down, wherever the shin swings
  vec3 a = uLegs[ i ], b = uLegs[ i + 1 ], c = b - vec3( 0.0, 0.078, 0.0 );
  f = normalize( mix( normalize( cross( b - a, X ) ), normalize( cross( c - b, X ) ), smoothstep( 0.19, 0.12, r.y ) ) );
  vec3 p = r.y > 0.155 ? a + ( b - a ) * ( ( 0.275 - r.y ) / 0.12 ) : b + ( c - b ) * ( ( 0.155 - r.y ) / 0.078 );
  return p + X * ( r.x - ( i == 0 ? 0.0906 : -0.0906 ) ) + f * r.z;
}`)
      .replace("#include <project_vertex>", /* glsl */ `{
        vec3 w = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, w0 = w; float far3 = length( out3 ), sits = uSeat.w - 1.0;
        bool cloth = far3 > 0.3, cape = far3 < 0.8;
        if ( cloth && sits > 0.0 && ! cape ) {
          float size = length( modelMatrix[ 0 ].xyz ); vec3 r = position * size, X = modelMatrix[ 0 ].xyz / size, fl, fr;
          vec3 l = onLeg( 0, r, X, fl ), q = onLeg( 4, r, X, fr ); float side = smoothstep( -0.07, 0.07, r.x ), k = sits * smoothstep( 0.34, 0.26, r.y );
          w = mix( w, mix( q, l, side ), k );
          #if defined( STANDARD ) && ! defined( FLAT_SHADED )
            vec3 f = normalize( mix( fr, fl, side ) );
            vNormal = normalize( mix( vNormal, mat3( viewMatrix ) * ( X * normal.x + cross( f, X ) * normal.y + f * normal.z ), k ) );
          #endif
          for ( int i = 0; i < 8; i++ ) {
            if ( i == 3 || i == 7 ) continue;
            vec3 a = uLegs[ i ], ab = uLegs[ i + 1 ] - a, d = w - a - ab * clamp( dot( w - a, ab ) / dot( ab, ab ), 0.0, 1.0 ); float n = max( length( d ), 0.001 );
            w += d / n * max( 0.0, 0.062 + ( far3 > 1.2 ? 0.005 : 0.0 ) - n ) * sits;
          }
        }
        if ( cloth && sits < 1.0 ) {
          vec3 v = w, o = normalize( mat3( modelMatrix ) * out3 ); float on = far3 > 1.2 ? 0.005 : 0.0;
          for ( int i = 0; i < 8; i++ ) {
            if ( i == 3 || i == 7 ) continue;
            vec3 a = uLegs[ i ], ab = uLegs[ i + 1 ] - a, c = a + ab * clamp( dot( v - a, ab ) / dot( ab, ab ), 0.0, 1.0 ), d = v - c;
            float along = dot( d, o ), side = length( d - along * o ), R = 0.094;
            float need = sqrt( max( 0.0, R * R - side * side ) );
            // layers of cloth keep their order
            if ( along < need ) v += o * ( ( need - along ) * 0.94 + on ) * smoothstep( R, R * 0.8, side );
          }
          w = mix( v, w, max( 0.0, sits ) );
        }
        if ( uSeat.w > 0.0 ) {
          vec3 d = w - uSeat.xyz; float rest = position.y * length( modelMatrix[ 0 ].xyz );
          if ( abs( d.x ) < ${CRATE.x} && abs( d.z ) < ${CRATE.z} && d.y < 0.002 ) {
            // what hangs from the knees hangs before the wood, a cape behind it, everything else lies on top
            if ( ! ( cloth && cape ) && rest < 0.155 ) w.z = uSeat.z + ${CRATE.z};
            else if ( cape && cloth && d.z + ${CRATE.z} < - d.y ) w.z = uSeat.z - ${CRATE.z};
            else w.y = uSeat.y + 0.002;
          }
        }
        transformed += inverse( mat3( modelMatrix ) ) * ( w - w0 );
      }
      #include <project_vertex>`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-draped`;
  return m;
}

/** stage boards: long planks with dark joints, worn unevenly, so a lamp from behind draws a path on them */
export function boards(color: THREE.Color): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.46, metalness: 0, dithering: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position.xz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
varying vec2 vAt;
float h1( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
      .replace("#include <color_fragment>", /* glsl */ `
float px = vAt.x / 0.17, id = floor( px ), e = min( fract( px ), 1.0 - fract( px ) ) * 0.17;
float off = h1( vec2( id, 3.0 ) ) * 2.4, py = ( vAt.y + off ) / 2.4, ey = min( fract( py ), 1.0 - fract( py ) ) * 2.4;
float w = fwidth( vAt.x ) + 0.0015, wy = fwidth( vAt.y ) + 0.0015;
float joint = max( 1.0 - smoothstep( 0.0016, 0.0016 + w, e ), 1.0 - smoothstep( 0.0016, 0.0016 + wy, ey ) ) * min( 1.0, 0.004 / w );
float grain = n2( vec2( vAt.x * 90.0, vAt.y * 5.0 + id * 7.0 ) ) * ( 1.0 - smoothstep( 0.004, 0.012, w ) );
float tone = 0.82 + 0.3 * h1( vec2( id, floor( py ) ) ) + 0.16 * ( grain - 0.5 );
diffuseColor.rgb *= tone * ( 1.0 - 0.75 * joint ) * smoothstep( -4.4, -1.4, vAt.y );`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness + 0.14 * n2( vAt * 3.1 ) + 0.1 * grain + 0.3 * joint;");
  };
  m.customProgramCacheKey = () => "cine-boards";
  return m;
}

/** heavy cloth hung in folds, standing on the floor at z */
export function curtain(width: number, height: number, z: number, material: THREE.Material): THREE.Mesh {
  const n = Math.round(width * 34), g = new THREE.PlaneGeometry(width, height, n, 6), p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + height / 2, k = 1 - 0.25 * (y / height);
    const f = Math.sin(x * 11.5 + 0.9 * Math.sin(x * 2.3)) * 0.075 + Math.sin(x * 5.1 + 1.3) * 0.045 + Math.sin(x * 23 + 2 * Math.sin(x * 3.1)) * 0.014;
    p.setXYZ(i, x + Math.sin(y * 1.4 + x * 3) * 0.012, y, f * k);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.position.z = z;
  return m;
}

const QUAD = "varying vec2 q; varying vec3 vw; void main(){ q = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4( position, 1.0 ); vw = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
const NOISE = "float h1( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }";
const air = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...extra });

const DOWN = new THREE.Vector3(0, -1, 0), WAY = new THREE.Vector3();
/** Light seen in the air of the room: a cone from the lamp to where it points, thick in the middle, gone at the edge and at the floor. */
export class Beam {
  readonly mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  constructor(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, color: THREE.Color) {
    const len = from.distanceTo(to), g = new THREE.CylinderGeometry(r0, r1, len, 40, 1, true).translate(0, -len / 2, 0);
    this.u = { uC: { value: color }, uA: { value: 0 }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(g, air(this.u,
      "varying vec3 vn; varying vec3 vv; varying float k; varying vec3 vw; void main(){ k = uv.y; vec4 w = modelMatrix * vec4( position, 1.0 ); vw = w.xyz; vec4 m = viewMatrix * w; vv = -m.xyz; vn = normalMatrix * normal; gl_Position = projectionMatrix * m; }",
      `uniform vec3 uC; uniform float uA; uniform float uT; varying vec3 vn; varying vec3 vv; varying float k; varying vec3 vw; ${NOISE}
       void main(){ float e = abs( dot( normalize( vn ), normalize( vv ) ) ); float a = pow( e, 2.6 ) * smoothstep( 0.0, 0.55, k ) * ( 0.25 + 0.75 * k );
       a *= 0.72 + 0.56 * n2( vw.xy * 1.9 + vec2( uT * 0.05, -uT * 0.03 ) + vw.z );
       a *= smoothstep( 0.0, 0.35, vw.y );
       gl_FragColor = vec4( uC * a * uA + ( h1( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 ); }`, { side: THREE.DoubleSide }));
    this.aim(from, to);
    this.mesh.renderOrder = 5;
  }
  aim(from: THREE.Vector3, to: THREE.Vector3) {
    this.mesh.position.copy(from);
    this.mesh.quaternion.setFromUnitVectors(DOWN, WAY.copy(to).sub(from).normalize());
  }
  set(a: number, t: number) {
    this.u.uA!.value = a;
    this.u.uT!.value = t;
  }
}

/** a bank of haze: a soft sheet facing the room that drifts and thins out at its rim */
export class Haze {
  readonly mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  constructor(x: number, y: number, z: number, w: number, h: number, color: THREE.Color, seed: number) {
    this.u = { uC: { value: color }, uA: { value: 0 }, uT: { value: 0 }, uS: { value: seed } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), air(this.u, QUAD,
      `uniform vec3 uC; uniform float uA; uniform float uT; uniform float uS; varying vec2 q; varying vec3 vw; ${NOISE}
       void main(){ float r = 1.0 - smoothstep( 0.1, 1.0, length( q ) ); vec2 p = q * 1.7 + vec2( uT * 0.045 + uS, uS * 1.7 - uT * 0.02 );
       float n = 0.6 * n2( p * 1.3 ) + 0.4 * n2( p * 2.9 + 4.0 ); gl_FragColor = vec4( uC * r * r * ( 0.35 + 0.9 * n ) * uA + ( h1( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 ); }`));
    this.mesh.position.set(x, y, z);
    this.mesh.renderOrder = 4;
  }
  set(a: number, t: number) {
    this.u.uA!.value = a;
    this.u.uT!.value = t;
  }
}

/** Dust: moved by the graphics card alone; a grain shines only while it hangs in one of the two cones. */
export class Dust {
  readonly points: THREE.Points;
  private u: Record<string, THREE.IUniform>;
  constructor(n: number, lamps: { from: THREE.Vector3; to: THREE.Vector3; cos: number; color: THREE.Color }[]) {
    const p = new Float32Array(n * 3), r = new Float32Array(n * 3);
    let s = 7;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) p.set([(rnd() - 0.5) * 4.4, rnd() * 2.5, -3.2 + rnd() * 5.6], i * 3), r.set([rnd(), rnd(), rnd()], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("rnd", new THREE.BufferAttribute(r, 3));
    this.u = {
      uT: { value: 0 }, uPx: { value: 900 }, uOn: { value: lamps.map(() => 0) }, uFrom: { value: lamps.map((l) => l.from.clone()) },
      uDir: { value: lamps.map((l) => l.to.clone().sub(l.from).normalize()) }, uCos: { value: lamps.map((l) => l.cos) }, uCol: { value: lamps.map((l) => l.color) },
    };
    const N = lamps.length;
    this.points = new THREE.Points(g, air(this.u,
      `attribute vec3 rnd; uniform float uT; uniform float uPx; uniform float uOn[${N}]; uniform vec3 uFrom[${N}]; uniform vec3 uDir[${N}]; uniform float uCos[${N}]; uniform vec3 uCol[${N}]; varying vec3 vc;
       void main(){ vec3 p = position; float t = uT + rnd.x * 40.0;
       p += vec3( sin( t * ( 0.13 + 0.1 * rnd.y ) + rnd.z * 6.3 ) * 0.22, 0.0, cos( t * ( 0.11 + 0.09 * rnd.z ) ) * 0.2 );
       p.y = mod( p.y - uT * ( 0.012 + 0.03 * rnd.y ) + 0.03 * sin( t * 0.7 ), 2.5 );
       vec3 c = vec3( 0.0 );
       for ( int i = 0; i < ${N}; i++ ) { vec3 d = p - uFrom[ i ]; float k = dot( normalize( d ), uDir[ i ] ); c += uCol[ i ] * uOn[ i ] * smoothstep( uCos[ i ], uCos[ i ] + 0.03, k ); }
       vec4 m = modelViewMatrix * vec4( p, 1.0 ); float z = max( 0.3, -m.z );
       // slow turning grains glint
       vc = c * ( 0.25 + 0.75 * pow( 0.5 + 0.5 * sin( t * ( 0.8 + rnd.z ) ), 4.0 ) ) * smoothstep( 0.35, 0.9, z );
       gl_PointSize = clamp( uPx * ( 0.0034 + 0.004 * rnd.z * rnd.z ) / z, 1.5, 0.05 * uPx ); gl_Position = projectionMatrix * m; }`,
      "varying vec3 vc; void main(){ float d = length( gl_PointCoord * 2.0 - 1.0 ); gl_FragColor = vec4( vc * ( 1.0 - smoothstep( 0.15, 1.0, d ) ), 1.0 ); }"));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }
  /** the n-th cone comes from and points somewhere else */
  aim(n: number, from: THREE.Vector3, to: THREE.Vector3) {
    (this.u.uFrom!.value as THREE.Vector3[])[n]!.copy(from);
    (this.u.uDir!.value as THREE.Vector3[])[n]!.copy(to).sub(from).normalize();
  }
  set(on: readonly number[], t: number, px: number) {
    const v = this.u.uOn!.value as number[];
    for (let i = 0; i < v.length; i++) v[i] = on[i]!;
    this.u.uT!.value = t;
    this.u.uPx!.value = px;
  }
}

/** Paper that drifts down once the light is up. Everything happens in the shader; `t` = seconds since it was let go. */
export class Paper {
  readonly mesh: THREE.InstancedMesh;
  private u: Record<string, THREE.IUniform>;
  constructor(n: number, colors: THREE.Color[]) {
    const g = new THREE.PlaneGeometry(0.034, 0.05), r = new Float32Array(n * 4);
    let s = 21;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n * 4; i++) r[i] = rnd();
    g.setAttribute("rnd", new THREE.InstancedBufferAttribute(r, 4));
    this.u = { uT: { value: -1 }, uL: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 rnd; uniform float uT; varying vec3 vn; varying vec3 vc;
        mat3 rot( vec3 a, float w ){ a = normalize( a ); float c = cos( w ), s = sin( w ), o = 1.0 - c; return mat3( o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c ); }
        void main(){ float t = max( 0.0, uT - rnd.w * 1.1 ); float v = 0.4 + 0.34 * rnd.y;
        vec3 at = vec3( ( rnd.x - 0.5 ) * 4.2, 1.6 + 1.0 * rnd.z - v * t, -2.3 + 2.0 * fract( rnd.w * 7.31 ) );
        at.x += 0.12 * sin( t * ( 1.6 + rnd.z ) + rnd.y * 6.3 ); at.z += 0.08 * cos( t * 1.9 + rnd.x * 6.3 );
        float up = step( 0.012, at.y ); at.y = max( 0.008 + 0.004 * rnd.x, at.y );
        mat3 R = up > 0.5 ? rot( rnd.xyz - 0.45, t * ( 2.2 + 3.0 * rnd.y ) + rnd.z * 6.3 ) : rot( vec3( 1.0, 0.0, 0.0 ), 1.5708 );
        vn = R * vec3( 0.0, 0.0, 1.0 ); vc = instanceColor;
        gl_Position = projectionMatrix * viewMatrix * vec4( at + R * position * step( 0.0, uT - rnd.w * 1.1 ), 1.0 ); }`,
      fragmentShader: "uniform float uL; varying vec3 vn; varying vec3 vc; void main(){ float d = 0.3 + 0.7 * abs( dot( normalize( vn ), normalize( vec3( -0.6, 0.65, 0.5 ) ) ) ); gl_FragColor = vec4( vc * d * uL, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    });
    this.mesh = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, colors[i % colors.length]!);
    this.mesh.frustumCulled = false;
  }
  set(t: number, light: number) {
    this.mesh.visible = t > 0;
    this.u.uT!.value = t;
    this.u.uL!.value = light;
  }
}

/** Something out of focus right before the lens (the edge of a curtain): a dark sheet whose rim melts away and takes a little of the light behind it. */
export function foreground(edge: number, soft: number, z: number, color: THREE.Color, rim: THREE.Color): { mesh: THREE.Mesh; set: (light: number) => void } {
  const u = { uC: { value: color }, uR: { value: rim }, uE: { value: edge }, uS: { value: soft }, uA: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, toneMapped: false, vertexShader: QUAD,
    fragmentShader: `uniform vec3 uC; uniform vec3 uR; uniform float uE; uniform float uS; uniform float uA; varying vec3 vw;
      void main(){ float x = vw.x - uE + 0.1 * sin( vw.y * 1.8 + 0.6 ) + 0.05 * sin( vw.y * 0.7 + 2.0 ); float a = smoothstep( 0.0, uS, x ); float f = 0.5 + 0.5 * sin( vw.x * 17.0 + sin( vw.x * 4.0 ) );
      gl_FragColor = vec4( uC * ( 0.5 + 0.5 * f ) + uR * uA * exp( -26.0 * abs( x - uS * 0.5 ) ) * 0.03, a );\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), m);
  mesh.position.set(edge + 1.4, 0.9, z);
  mesh.renderOrder = 8;
  return { mesh, set: (l) => { u.uA.value = l; } };
}
