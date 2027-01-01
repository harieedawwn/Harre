/**
 * The light of the tea shop: one small shader for everything solid (vertex colour + gloss, glow-through and baked occlusion, see
 * tools/3d/tea/geo.mjs), lit by a studio that exists only as formulas: a large window at the upper left, a strip at the right, the
 * sky above. No shadow maps, no environment map, no textures but the wall of the cup: a phone draws a whole room in a few calls.
 */
import * as THREE from "three";
import { EDGE, FLOOR, H, R0, R1, REP, SPAN, TALL, TEA, WALL } from "./shape";

const c = (hex: string) => new THREE.Color(hex);
/** shared by every material of a page: the hour of the day and the colour of the quiz */
export const LIGHT = {
  uKey: { value: new THREE.Vector3(-0.48, 0.74, 0.62).normalize() },
  uKeyC: { value: c("#fff1dc").multiplyScalar(0.92) },
  uSky: { value: c("#e6ecff").multiplyScalar(0.66) },
  uGround: { value: c("#a78a86").multiplyScalar(0.62) },
  /** the quiz's hue: dark and light of one tone */
  uT0: { value: c("#7c3b3f") },
  uT1: { value: c("#d98d86") },
  /** what one sees through the window */
  uDay: { value: c("#dff0ff") },
};
/** 0 = opening, 1 = closing time: the day goes, the lamps of the shop stay */
export function hour(k: number) {
  const e = Math.max(0, (k - 0.5) / 0.5), s = e * e * (3 - 2 * e), m = Math.max(0, 1 - k / 0.3);
  LIGHT.uKeyC.value.setRGB(0.95 - 0.1 * s, 0.875 - 0.27 * s - 0.03 * m, 0.74 - 0.36 * s + 0.02 * m, THREE.LinearSRGBColorSpace);
  LIGHT.uDay.value.setRGB(0.72 - 0.62 * s, 0.86 - 0.79 * s - 0.1 * m, 0.98 - 0.76 * s - 0.25 * m, THREE.LinearSRGBColorSpace);
  LIGHT.uSky.value.setRGB(0.53 - 0.2 * s, 0.56 - 0.22 * s, 0.68 - 0.1 * s, THREE.LinearSRGBColorSpace);
}
/** h and c as in ui/tokens.css */
export function paint(h: number, chroma: number) {
  const q = (L: number, C: number) => { const a = (h / 180) * Math.PI, A = C * Math.cos(a), B = C * Math.sin(a), l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.min(1, Math.max(0, v))) as [number, number, number]; };
  LIGHT.uT0.value.setRGB(...q(0.4, chroma * 0.95), THREE.LinearSRGBColorSpace);
  LIGHT.uT1.value.setRGB(...q(0.74, chroma * 0.85), THREE.LinearSRGBColorSpace);
}

const f = (x: number) => x.toFixed(5);
const VERT = /* glsl */ `
attribute vec4 aCol; attribute vec4 aMat;
varying vec3 vN, vP, vC; varying vec4 vM; varying vec3 vO;
uniform vec3 uShape; // radius below, radius above, height
#ifdef HAND
uniform vec3 uSkin, uSleeve; uniform float uCurl, uThumb;
void turn(inout vec2 p, inout vec2 n, vec2 o, float a){ float s = sin(a), c = cos(a); mat2 m = mat2(c, s, -s, c); p = o + m*(p - o); n = m*n; }
#endif
#ifdef BODY
uniform float uTop, uLevel, uCov, uPop;
float radius(float y){ float q = y >= .06 ? 0. : .033*(1. - sqrt(max(0., 1. - pow(1. - y/.06, 2.)))); return mix(uShape.x, uShape.y, y/uShape.z) - q; }
#endif
void main(){
  vec3 p = position, n = normal; float kind = floor(aMat.x*15.94 + .5);
#ifdef BODY
  if(kind > .5 && kind < 2.5){
    float y = ${f(FLOOR)} + p.y*(uTop - ${f(FLOOR)}), r = radius(y);
    p = vec3(p.x*r, y, p.z*r);
    if(kind < 1.5) n = normalize(vec3(n.x, (uShape.x - uShape.y)/uShape.z, n.z));
  } else if(uCov < 1.){
    // the cream grows with the level below it, what lies on it comes last
    float full = ${f(1.1)}, g = smoothstep(0., 1., uCov);
    if(kind > 3.5){ vec3 b = vec3(0., full + .12, 0.); p = b + (p - b)*uPop; p.y -= (1. - g)*.18; }
    else p.y = full + (p.y - full)*g;
    p.xz *= radius(uTop)/radius(full);
    p.y += uTop - full;
  } else if(kind > 3.5 && uPop < 1.) { vec3 b = vec3(0., 1.22, 0.); p = b + (p - b)*uPop; }
#endif
  vO = p; vC = pow(aCol.rgb, vec3(2.2)); vM = vec4(kind, aMat.yzw);
#ifdef HAND
  // the further up, the more of the bend: no joint, like a soft toy
  float th = aCol.b, w1 = smoothstep(.02, .36, p.y)*(1. - th);
  turn(p.yz, n.yz, vec2(.06, -.03), -uCurl*w1*1.9); turn(p.xz, n.xz, vec2(-.1, -.03), uThumb*th*1.1);
  vC = mix(uSleeve, uSkin, step(.5, aCol.r));
#endif
#ifdef USE_INSTANCING
  mat4 m = modelMatrix*instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
  vC *= instanceColor;
#endif
  vec4 w = m*vec4(p, 1.); vP = w.xyz; vN = mat3(m)*n;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const STUDIO = /* glsl */ `
uniform vec3 uKey, uKeyC, uSky, uGround, uT0, uT1, uDay;
float pane(vec3 r, vec3 c, vec2 s, float soft){
  vec3 u = normalize(vec3(c.z, 0., -c.x)), v = cross(c, u); float d = dot(r, c); if(d <= 0.) return 0.;
  vec2 q = smoothstep(s + soft, max(s - soft, 0.), abs(vec2(dot(r, u), dot(r, v))/d)); return q.x*q.y;
}
vec3 studio(vec3 alb, vec3 N, vec3 V, float gloss, float sss, float ao){
  float nl = dot(N, uKey), nv = max(dot(N, V), 0.);
  float d = smoothstep(-.35 - .5*sss, 1.05, nl);
  vec3 amb = mix(uGround, uSky, N.y*.5 + .5)*ao;
  // light that wanders through soft things comes out in their own colour, never grey
  amb *= 1. + .3*sss*ao; vec3 shade = mix(alb, alb*alb*1.25 + alb*.12, (1. - d)*.45*(1. - .5*sss));
  vec3 c = shade*(amb + uKeyC*d*(.35 + .65*ao));
  c += alb*uKeyC*sss*.16*pow(1. - nv, 2.)*ao;
  vec3 R = reflect(-V, N); float soft = mix(.85, .07, gloss), fr = pow(1. - nv, 4.);
  float w = pane(R, normalize(vec3(-.55, .62, .56)), vec2(.3, .42), soft)*1.1 + pane(R, normalize(vec3(.86, .22, .45)), vec2(.1, .6), soft)*.35;
  c += uKeyC*w*(.02 + .62*gloss*gloss)*(.3 + .7*ao);
  c += uSky*fr*(.1 + .5*gloss)*ao*max(0., R.y*.5 + .6);
  return c;
}
vec3 film(vec3 c){ vec3 k = max(c - .72, 0.); return min(c, .72) + .28*(1. - exp(-k/.28)); }`;
const FRAG = /* glsl */ `
varying vec3 vN, vP, vC; varying vec4 vM; varying vec3 vO; uniform vec3 uTint, uGlow;
${STUDIO}
#ifdef BODY
uniform sampler2D uWall, uRelief, uEdge; uniform vec3 uTea[3]; uniform vec3 uCream; uniform vec3 uShape;
uniform float uLevel, uTop, uCov; uniform vec4 uTopping; // strip, how far it has sunk 0..1, seen 0 or 1, tank
uniform float uKind;
void inside(inout vec3 alb, inout vec3 N, inout float gloss, inout float sss, float lid){
  vec3 q = vO; float a = atan(q.x, q.z)/6.2831853, u0 = fract(a), u1 = fract(a + .5) - .5, u = fwidth(u0) <= fwidth(u1) + 1e-5 ? u0 : u1, ang = a*6.2831853;
  float y = q.y, g = y/max(uLevel, .2) + sin(ang*3. + y*7.)*.035 + sin(ang*5. - y*13.)*.02;
  vec3 tea = mix(uTea[0], uTea[1], smoothstep(-.02, .5, g)); tea = mix(tea, uTea[2], smoothstep(.45, 1.08, g)*.9);
  float edge = pow(1. - abs(dot(N, normalize(cameraPosition - vP))), 3.); alb = mix(tea, uTea[2], lid*.55); alb = mix(alb, alb*uTea[0]*1.5, edge*.5*(1. - lid)); gloss = .42; sss = .7;
  vec3 T = vec3(cos(ang), 0., -sin(ang)), O = N;
  if(uTopping.z > 0. && lid < .5){
    vec3 V = normalize(cameraPosition - vP); float side = dot(V, T), up = V.y, face = max(dot(V, O), .25);
    float k = uTopping.y, fall = smoothstep(0., 1., k);
    vec2 st = vec2(u, (y - ${f(FLOOR)}*.6 - (1. - fall)*.55)/${f(TALL)});
    if(uTopping.w > 0.){ // a tank: the full rows again and again
      float rows = (y*uTopping.w + .03)/${f(REP)}, r0 = fract(rows), r1 = fract(rows + .5) - .5; st.y = ((fwidth(r0) <= fwidth(r1) + 1e-5 ? r0 : r1)*${f(REP)})/${f(TALL)};
      st.y = mod(st.y*${f(TALL)} - .0001, ${f(REP)})/${f(TALL)};
    }
    float seen = step(0., st.y)*step(st.y, .995);
    #define AT(s) vec2((s).x, 1. - (uTopping.x + 1. - clamp((s).y, .004, .996))*.25)
    vec2 dx = vec2(dFdx(u), dFdx(y)/${f(TALL)}*.25*max(1., uTopping.w)), dy = vec2(dFdy(u), dFdy(y)/${f(TALL)}*.25*max(1., uTopping.w));
    float deep = (1. - textureGrad(uWall, AT(st), dx, dy).a)*.05;
    st -= vec2(side/${f(SPAN)}, up/${f(TALL)})*deep/face;
    vec4 w = textureGrad(uWall, AT(st), dx, dy); vec3 r = textureGrad(uRelief, AT(st), dx, dy).xyz; r.xy = r.xy*2. - 1.;
    float m = smoothstep(.02, .8, w.a)*seen*smoothstep(0., .1, k)*smoothstep(0., .03, uLevel - y);
    vec3 t = pow(w.rgb, vec3(2.2));
    alb = mix(alb*(1. - .22*seen*smoothstep(.02, .3, w.a)), t, m);
    vec3 n = normalize(T*r.x + vec3(0., r.y, 0.) + O*sqrt(max(.03, 1. - dot(r.xy, r.xy))));
    N = normalize(mix(N, n, m)); gloss = mix(gloss, r.z*.97, m); sss = mix(sss, .25, m);
  }
  if(uCov > 0.){
    float e = (y - uLevel - ${f(EDGE.from)} + (1. - uCov)*.34)/${f(EDGE.to - EDGE.from)}; vec2 s = vec2(u, clamp(e, .01, .99)), o = vec2(2.5/${EDGE.w}., 2.5/${EDGE.h}.);
    vec2 gx = vec2(dFdx(u), dFdx(s.y)), gy = vec2(dFdy(u), dFdy(s.y));
    #define CH(v) (uKind < .5 ? (v).r : uKind < 1.5 ? (v).g : (v).b)
    vec4 b = textureGrad(uEdge, s, gx, gy); float sd = max(CH(b), lid);
    float m = smoothstep(.4, .6, sd), px = CH(textureGrad(uEdge, s + vec2(o.x, 0.), gx, gy)) - CH(textureGrad(uEdge, s - vec2(o.x, 0.), gx, gy)), py = CH(textureGrad(uEdge, s + vec2(0., o.y), gx, gy)) - CH(textureGrad(uEdge, s - vec2(0., o.y), gx, gy));
    vec3 cr = uCream; if(uKind > .5 && uKind < 1.5) cr = mix(cr, vec3(.035, .014, .009), b.a*smoothstep(.55, .8, sd));
    alb = mix(alb*(1. - .3*smoothstep(.12, .45, sd)), cr, m);
    N = normalize(mix(N, normalize(O - (T*px + vec3(0., py, 0.))*1.5*(1. - lid)), m)); gloss = mix(gloss, .5, m); sss = mix(sss, .6, m);
  }
}
#endif
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), alb = vC; float kind = vM.x, gloss = vM.y, sss = vM.z, ao = vM.w;
  if(!gl_FrontFacing){ N = -N; alb *= .5; }
#ifdef BODY
  if(kind > .5 && kind < 2.5){ float l = step(1.5, kind); inside(alb, N, gloss, sss, l); ao = l > .5 ? .92 : mix(.72, 1., smoothstep(0., .22, vO.y)); }
#endif
  if(kind > 2.5 && kind < 3.5) alb = mix(uT0, uT1, vC.r)*(1. + vC.g);
#ifdef TILES
  if(kind > 5.5 && kind < 6.5){
    // tiles in rows that are shifted by half, every one a breath lighter or darker; the joint is soft where it gets thin
    vec2 q = vec2(vO.x/.5, vO.y/.25); q.x += .5*mod(floor(q.y), 2.); vec2 id = floor(q), f = fract(q), w = max(fwidth(q), vec2(1e-4)), e = vec2(.5, .25);
    vec2 d = min(f, 1. - f)*e, jw = w*e; float joint = 1. - smoothstep(.006 - jw.x*.5, .012 + jw.x, d.x)*smoothstep(.006 - jw.y*.5, .012 + jw.y, d.y);
    float n = fract(sin(dot(id, vec2(12.7, 78.2)))*437.5), low = step(vO.y, 2.2);
    alb = mix(uT0, uT1, .8 + .07*n - .1*low); alb = mix(alb, mix(uT0, uT1, .5), joint*.75); N.y += (smoothstep(.96, .9, f.y) - 1.)*-.25*(1. - joint);
  }
#endif
  vec3 day = uDay;
  if(kind > 6.5){ float h = vO.y - .2; day *= mix(vec3(1.12, 1.02, .86), vec3(.72, .93, 1.12), smoothstep(.1, 1.9, h));
    day = mix(day, uDay*vec3(.62, .86, .74), .6*smoothstep(.03, -.03, h - .62 - .16*sin(vO.x*1.7 + .6))); day = mix(day, uDay*vec3(.5, .74, .6), .6*smoothstep(.03, -.03, h - .4 - .13*sin(vO.x*2.3 - 1.2))); }
  vec3 col = kind > 6.5 ? day : kind > 4.5 && kind < 5.5 ? vC*uGlow : studio(alb*uTint, N, V, gloss, sss, ao);
  gl_FragColor = vec4(film(col), 1.);
  #include <colorspace_fragment>
}`;

const mats = (o: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, ...o });
/** everything solid in the rooms */
export const solid = (tiles = false, both = false) => mats({ side: both ? THREE.DoubleSide : THREE.FrontSide, defines: tiles ? { TILES: "" } : {}, uniforms: { ...LIGHT, uShape: { value: new THREE.Vector3(1, 1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1.5, 1.5, 1.5) } } });
/** A mitten: colours are masks (skin, sleeve, thumb); `uCurl` bends the soft part that stands for the fingers, `uThumb` lays the thumb on. */
export function mitten(skin: string, sleeve: string) {
  const u = { uSkin: { value: c(skin) }, uSleeve: { value: c(sleeve) }, uCurl: { value: 0 }, uThumb: { value: 0 } };
  const m = mats({ defines: { HAND: "" }, uniforms: { ...LIGHT, ...u, uShape: { value: new THREE.Vector3(1, 1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1, 1, 1) } } });
  return Object.assign(m, { u });
}

export interface Pictures { wall: THREE.Texture; relief: THREE.Texture; edge: THREE.Texture }
export interface BodyUniforms { uLevel: { value: number }; uTop: { value: number }; uCov: { value: number }; uPop: { value: number }; uKind: { value: number }; uTopping: { value: THREE.Vector4 }; uTea: { value: THREE.Color[] }; uCream: { value: THREE.Color }; uShape: { value: THREE.Vector3 } }
/** a cup or a tank with something in it */
export function filled(p: Pictures): THREE.ShaderMaterial & { u: BodyUniforms } {
  const u: BodyUniforms = {
    uLevel: { value: 0.1 }, uTop: { value: 0.1 }, uCov: { value: 0 }, uPop: { value: 1 }, uKind: { value: 0 }, uTopping: { value: new THREE.Vector4() },
    uTea: { value: [c("#000"), c("#000"), c("#000")] }, uCream: { value: c("#fff") }, uShape: { value: new THREE.Vector3(R0 - WALL, R1 - WALL, H) },
  };
  const m = mats({ defines: { BODY: "" }, uniforms: { ...LIGHT, ...u, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1, 1, 1) }, uWall: { value: p.wall }, uRelief: { value: p.relief }, uEdge: { value: p.edge } } });
  return Object.assign(m, { u });
}
/** Clear plastic in one layer: the far side, the near side, the rim, in this order. Nothing in it depends on sorting. */
export function clear(o: { line?: { value: number } } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...LIGHT, uLine: o.line ?? { value: 0 }, uTall: { value: H } },
    vertexShader: /* glsl */ `attribute vec4 aMat; varying vec3 vN, vV; varying float vK, vY;
    void main(){ vK = floor(aMat.x*15.94 + .5); vY = position.y;
    #ifdef USE_INSTANCING
      mat4 m = modelViewMatrix*instanceMatrix;
    #else
      mat4 m = modelViewMatrix;
    #endif
      vec4 p = m*vec4(position, 1.); vN = mat3(m)*normal; vV = -p.xyz; gl_Position = projectionMatrix*p; }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vV; varying float vK, vY; uniform vec3 uKeyC, uT0; uniform float uLine, uTall;
    void main(){ vec3 N = normalize(vN), V = normalize(vV); float nv = abs(dot(N, V)), e = 1. - nv, y = vY/uTall; vec3 c = vec3(1.); float a;
      // how far left or right on the round wall, seen from the eye: the highlight stays where the window is
      vec3 side = normalize(cross(vec3(0., 1., 0.), V)); float x = dot(N, side);
      if(vK < .5){ a = .07 + .28*e*e; }
      else if(vK < 1.5){
        float ends = smoothstep(.1, .17, y)*smoothstep(.9, .82, y);
        float big = smoothstep(.125, .085, abs(x + .56))*ends, thin = smoothstep(.04, .018, abs(x - .76))*smoothstep(.2, .3, y)*smoothstep(.84, .74, y);
        a = .035 + .5*e*e*e + big*.62 + thin*.34; c = mix(vec3(1.), uKeyC*1.1, .3);
        float l = smoothstep(.0085, .006, abs(vY - uLine))*step(.01, uLine); c = mix(c, vec3(.72, .03, .05), l); a = mix(a, .95, l);
      } else { a = .62 + .3*e; }
      gl_FragColor = vec4(c, clamp(a, 0., 1.));
      #include <colorspace_fragment>
    }`,
  });
}
export { TEA };
