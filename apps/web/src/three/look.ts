/** One look for everything in the toy town: matte colour, a soft two-step ramp, lilac shadows, a gentle rim. */
import * as THREE from "three";

export const SUN = new THREE.Color(0xfff0d2);
export const SKY = new THREE.Color(0xd3e2ff);
export const BOUNCE = new THREE.Color(0xf0cfae);
export const SHADE = new THREE.Color(0x6a5aa8);

let ramp: THREE.DataTexture | null = null;
/** Light ramp over N·L: shade, a soft step at the terminator, a second softer one toward the light. */
function gradient(): THREE.DataTexture {
  if (ramp) return ramp;
  const n = 256;
  const d = new Uint8Array(n);
  const st = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  for (let i = 0; i < n; i++) {
    const nl = (i / (n - 1)) * 2 - 1;
    d[i] = Math.round(255 * (0.7 * st(-0.22, 0.3, nl) + 0.3 * st(0.3, 0.85, nl)));
  }
  ramp = new THREE.DataTexture(d, n, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const RIM = /* glsl */ `
  {
    vec3 rv = normalize( vViewPosition );
    float rim = pow( 1.0 - saturate( dot( normal, rv ) ), 3.0 );
    float up = smoothstep( -0.2, 0.9, normal.y );
    outgoingLight += diffuseColor.rgb * uRim * rim * ( 0.35 + 0.65 * up );
  }
  #include <opaque_fragment>`;

export interface ToyMaterial extends THREE.MeshToonMaterial {
  u: Record<string, THREE.IUniform>;
}

/** Map pieces: sRGB vertex colour in rgb, baked ambient occlusion in alpha. */
export function mapMaterial(rim = 0.12): ToyMaterial {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradient() }) as unknown as ToyMaterial;
  m.u = { uRim: { value: rim }, uShade: { value: SHADE } };
  m.defines = { ...m.defines };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 tint;\nvarying vec4 vTint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTint = vec4( pow( tint.rgb, vec3( 2.2 ) ), tint.a );");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vTint;\nuniform float uRim;\nuniform vec3 uShade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vTint.rgb;")
      .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= mix( uShade, vec3( 1.0 ), vTint.a );\nreflectedLight.directDiffuse *= mix( 0.72, 1.0, vTint.a );")
      .replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => "harre-map";
  return m;
}

let soft: THREE.DataTexture | null = null;
/** Same light without a step: sculpted faces need a smooth fall-off. */
function softRamp(): THREE.DataTexture {
  if (soft) return soft;
  const d = Uint8Array.from({ length: 256 }, (_, i) => {
    const k = Math.min(1, Math.max(0, ((i / 255) * 2 - 1 + 0.3) / 1.25));
    return Math.round(255 * k * k * (3 - 2 * k));
  });
  soft = new THREE.DataTexture(d, 256, 1, THREE.RedFormat);
  soft.minFilter = soft.magFilter = THREE.LinearFilter;
  soft.needsUpdate = true;
  return soft;
}

/** Night on the toy stages (`Stage3D.mood`): the lamp behind everybody, which draws only their edges; black by day. */
export const EDGE = { uEdge: { value: new THREE.Color(0) }, uFrom: { value: new THREE.Vector3(-0.3, 0.35, -0.9).normalize() } };
/** avatar.glb: atlas colour, `mask` = how much skin tone, hair colour and "eye" (glossy in the scenes of three/cine) a vertex takes. Both sides are drawn: brims, locks and hems are one layer thin. */
export function vinylMaterial(atlas: THREE.Texture | null, skin: number, hair: number): ToyMaterial {
  const m = new THREE.MeshToonMaterial({ gradientMap: softRamp(), map: atlas, side: THREE.DoubleSide, shadowSide: THREE.BackSide }) as unknown as ToyMaterial;
  m.u = { uRim: { value: 0.4 }, uSkin: { value: new THREE.Color(skin) }, uHair: { value: new THREE.Color(hair) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u, EDGE);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 mask;\nvarying vec3 vMask;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = mask;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMask;\nuniform vec3 uSkin;\nuniform vec3 uHair;\nuniform float uRim;\nuniform vec3 uEdge;\nuniform vec3 uFrom;")
      .replace(
        "#include <color_fragment>",
        "diffuseColor.rgb *= mix( vec3( 1.0 ), uSkin, vMask.r ) * mix( vec3( 1.0 ), uHair, vMask.g );",
      )
      .replace("#include <opaque_fragment>", /* glsl */ `{
        vec3 way = normalize( ( viewMatrix * vec4( uFrom, 0.0 ) ).xyz );
        float side = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        outgoingLight += uEdge * ( diffuseColor.rgb + 0.08 ) * smoothstep( -0.2, 0.8, dot( normal, way ) ) * ( 0.1 + 0.9 * side * side );
      }
      ` + RIM);
  };
  m.customProgramCacheKey = () => "harre-vinyl";
  return m;
}

/** The light ramps are shared by every material: let the graphics card forget them with the stage. */
export function releaseRamps() {
  ramp?.dispose();
  soft?.dispose();
}

/** props/yard.glb: plain atlas colour in the light of the town. */
export function propMaterial(atlas: THREE.Texture | null): ToyMaterial {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradient(), map: atlas }) as unknown as ToyMaterial;
  m.u = { uRim: { value: 0.15 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uRim;").replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => "harre-prop";
  return m;
}

/** Bright midday: warm key with soft shadows, wide sky fill with a warm bounce. Never dark. */
export function lights(size: number, cx: number, cz: number): { sun: THREE.DirectionalLight; fill: THREE.HemisphereLight } {
  const sun = new THREE.DirectionalLight(SUN, 2.35);
  sun.position.set(cx - 7.5, 15, cz + 8.5);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = true;
  const c = sun.shadow.camera;
  // the frustum covers the whole map and never moves, so shadow edges cannot swim
  c.left = -size;
  c.right = size;
  c.top = size * 0.78;
  c.bottom = -size * 0.72;
  c.near = 2;
  c.far = 38;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3.2;
  const fill = new THREE.HemisphereLight(SKY, BOUNCE, 1.75);
  return { sun, fill };
}
