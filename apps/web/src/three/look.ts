/** One look for everything in the toy town: matte colour, a soft two-step ramp, lilac shadows, a gentle rim. */
import * as THREE from "three";

export const SUN = new THREE.Color(0xfff0d2);
export const SKY = new THREE.Color(0xd3e2ff);
export const BOUNCE = new THREE.Color(0xf0cfae);
export const SHADE = new THREE.Color(0x6a5aa8);
export const INK = new THREE.Color(0x3a3266);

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

export type Slots = THREE.Color[];
export const SLOTS = 10;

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

/** Avatars: ten colour slots, a drawn face from the atlas, and an "anonymous shadow" mix. */
export function avatarMaterial(faces: THREE.Texture | null): ToyMaterial {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradient() }) as unknown as ToyMaterial;
  m.u = {
    uRim: { value: 0.75 },
    uPal: { value: Array.from({ length: SLOTS }, () => new THREE.Color(1, 1, 1)) },
    uFaces: { value: faces },
    uCell: { value: new THREE.Vector2() },
    uSil: { value: 0 },
    uInk: { value: INK },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float slot;\nattribute vec3 face;\nuniform vec3 uPal[${SLOTS}];\nvarying vec3 vPal;\nvarying vec3 vFace;`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPal = uPal[ int( slot + 0.5 ) ];\nvFace = face;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPal;\nvarying vec3 vFace;\nuniform sampler2D uFaces;\nuniform vec2 uCell;\nuniform float uSil;\nuniform vec3 uInk;\nuniform float uRim;")
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        vec2 fuv = clamp( vFace.xy, 0.004, 0.996 );
        vec4 fc = texture2D( uFaces, ( uCell + vec2( fuv.x, fuv.y ) ) / vec2( 8.0, 4.0 ) );
        float fm = fc.a * step( 0.5, vFace.z );
        vec3 base = mix( vPal, pow( fc.rgb / max( fc.a, 0.001 ), vec3( 2.2 ) ), fm );
        // a shadow keeps two pale eyes and nothing else
        vec2 e = ( vec2( abs( fuv.x - 0.5 ), fuv.y ) - vec2( 0.205, 0.43 ) ) / vec2( 0.06, 0.105 );
        float eye = ( 1.0 - smoothstep( 0.9, 1.05, length( e ) ) ) * step( 0.5, vFace.z );
        diffuseColor.rgb = mix( base, mix( uInk, vec3( 0.93, 0.95, 1.0 ), eye ), uSil );`,
      )
      .replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => "harre-avatar";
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

/** avatar.glb: atlas colour, `mask` = how much skin tone, hair colour and "eye" (the pale part of an anonymous shadow) a vertex takes. */
export function vinylMaterial(atlas: THREE.Texture | null, skin: number, hair: number): ToyMaterial {
  const m = new THREE.MeshToonMaterial({ gradientMap: softRamp(), map: atlas }) as unknown as ToyMaterial;
  m.u = { uRim: { value: 0.4 }, uSkin: { value: new THREE.Color(skin) }, uHair: { value: new THREE.Color(hair) }, uSil: { value: 0 }, uInk: { value: INK } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 mask;\nvarying vec3 vMask;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = mask;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMask;\nuniform vec3 uSkin;\nuniform vec3 uHair;\nuniform vec3 uInk;\nuniform float uSil;\nuniform float uRim;")
      .replace(
        "#include <color_fragment>",
        "diffuseColor.rgb *= mix( vec3( 1.0 ), uSkin, vMask.r ) * mix( vec3( 1.0 ), uHair, vMask.g );\ndiffuseColor.rgb = mix( diffuseColor.rgb, mix( uInk, vec3( 0.93, 0.95, 1.0 ), vMask.b ), uSil );",
      )
      .replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => "harre-vinyl";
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
