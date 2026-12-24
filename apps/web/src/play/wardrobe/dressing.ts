/**
 * The dressing room: your avatar in 3D, turned with a finger. The only three.js on a phone: Figure.tsx loads this file after the
 * lobby is usable and only where it runs well; everywhere else the flat picture stays. 30 frames a second, nothing while hidden.
 */
import * as THREE from "three";
import { AvatarFactory, type Avatar, type Expression } from "../../three/avatars";
import { lights, releaseRamps } from "../../three/look";

/** what the room may fetch in all, code included; a garment past it is shown as a picture */
const MOST = 900 * 1024, CODE = 200 * 1024;
/** the same lens and frame as the flat picture (three/dev/sprites.ts, ui/Avatar.tsx): the change from one to the other is not seen */
const VIEW = { w: 480, h: 720 }, FULL = { x: 56, y: 96, w: 392, h: 548 };
const REST = 0.38; // three-quarter view, radians
const breath = () => new Promise((r) => setTimeout(r, 16));

export interface Room {
  /** false = could not be had: show the picture */
  wear(code: string): Promise<boolean>;
  dispose(): void;
}

function fetched(): number {
  return performance.getEntriesByType("resource").reduce((a, r) => (r.name.includes("/3d/wear/") || r.name.includes("/3d/avatar/") ? a + ((r as PerformanceResourceTiming).encodedBodySize || 0) : a), CODE);
}

export async function enter(box: HTMLElement, code: string, o: { lost: () => void; test: boolean }): Promise<Room> {
  const f = await AvatarFactory.light();
  await breath();
  await f.need(code);
  await breath();
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  const canvas = r.domElement;
  r.setClearColor(0, 0);
  let gone = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, VIEW.w / VIEW.h, 0.5, 20);
  cam.position.set(0, 0.98, 5);
  cam.lookAt(0, 0.71, 0);
  const { sun, fill } = lights(4, 0, 0);
  sun.castShadow = false;
  scene.add(sun, sun.target, fill);
  await breath();
  const me: Avatar = f.spawn(code, "", { id: "dressing" });
  scene.add(me.root);
  me.setExpr("smile");

  const size = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    r.setSize(w, h);
    // where object-fit puts the picture in this box
    const k = Math.min(w / FULL.w, h / FULL.h), left = (w - FULL.w * k) * (matchMedia("(orientation:landscape)").matches ? 0.36 : 0.5), top = h - FULL.h * k;
    cam.setViewOffset(VIEW.w * k, VIEW.h * k, FULL.x * k - left, FULL.y * k - top, w, h);
  };
  size();

  // ---------- turning
  let yaw = 0.2, speed = 0, held: number | null = null, x0 = 0, t0 = 0, free = 0, goal = REST;
  const near = (a: number) => a + Math.round((yaw - a) / (Math.PI * 2)) * Math.PI * 2;
  const down = (e: PointerEvent) => {
    if (held !== null || !e.isPrimary || e.button) return;
    held = e.pointerId; x0 = e.clientX; t0 = e.timeStamp; speed = 0;
    box.setPointerCapture(held);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    const d = ((e.clientX - x0) / Math.max(160, Math.min(420, box.clientWidth))) * Math.PI * 1.5, dt = Math.max(1, e.timeStamp - t0) / 1000;
    yaw += d;
    speed = speed * 0.5 + (d / dt) * 0.5;
    x0 = e.clientX; t0 = e.timeStamp;
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    held = null;
    // a finger that rested before it left does not throw
    speed = e.type === "pointerup" && e.timeStamp - t0 < 80 ? Math.max(-9, Math.min(9, speed)) : 0;
    free = 0; goal = REST;
  };
  box.addEventListener("pointerdown", down);
  box.addEventListener("pointermove", move);
  for (const n of ["pointerup", "pointercancel"] as const) box.addEventListener(n, up);

  // ---------- being somebody: looks about, shifts, now and then a small pose
  const some = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!, rand = (a: number, b: number) => a + Math.random() * (b - a);
  let next = rand(3, 5), t = 0, eyes = Infinity, last = "";
  const glance = (x: number, y: number, z: number, secs: number) => { const s = Math.sin(yaw), c = Math.cos(yaw); me.lookAt({ x: x * c + z * s, y, z: z * c - x * s }); eyes = t + secs; };
  const act = (clip: string, e: Expression, secs: number) => { me.play(clip, { fade: 0.35, then: () => me.rest(0.45) }); me.setExpr(e, secs); };
  const IDEAS: Record<string, () => void> = {
    look: () => glance(rand(-1.2, 1.2), rand(0.7, 1.3), 1.6, rand(1, 2)),
    shift: () => { me.cock = rand(-0.09, 0.09); },
    clothes: () => { glance(rand(-0.3, 0.3), 0.25, 0.7, 1.1); me.setExpr("proud", 1.2); },
    stretch: () => act("Idle_Stretch", "smile", 3),
    wave: () => act("Wave", "laugh", 1.6),
    pose: () => act(some(["Pose_Peace", "Pose_Proud", "Pose_Cool", "Pose_Shy", "Pose_Heart"]), some(["wink", "smile", "laugh"] as const), 2),
  };
  const react = (was: string, now: string) => {
    const slot = [...now].findIndex((c, i) => c !== was[i]), many = [...now].filter((c, i) => c !== was[i]).length > 2;
    next = t + rand(3.5, 6);
    if (held === null) goal = slot === 7 && !many && now[7] !== "0" ? Math.PI - 0.6 : REST; // something on the back is shown
    free = goal === REST ? 0 : 9;
    if (many) act("Hop", "laugh", 1.4);
    else if (slot === 4) { glance(0, 0.2, 0.7, 0.8); act("Hop", "smile", 1.2); }
    else if (slot === 6) me.setExpr("wink", 1);
    else if (slot === 7) glance(-0.8, 0.8, -0.6, 1.4);
    else { glance(0.25, 1.75, 0.9, 0.9); me.setExpr("surprised", 0.5); }
  };

  // ---------- the clock
  let before = 0, raf = 0, frames = 0, spent = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (now - before < 31) return;
    const dt = Math.min(0.1, (now - before) / 1000), start = performance.now();
    before = now; t += dt;
    if (held === null) {
      yaw += speed * dt;
      speed *= Math.exp(-2.6 * dt);
      free += dt;
      if (goal !== REST && free > 11) (goal = REST), (free = 3);
      if (free > 3) { speed = Math.abs(speed) < 0.02 ? 0 : speed; yaw += (near(goal) - yaw) * (1 - Math.exp(-(goal === REST ? 1.8 : 4.5) * dt)); }
    }
    if (t > eyes) { me.lookAt(null); eyes = Infinity; }
    if (t > next) {
      const pick = some(["look", "look", "look", "shift", "shift", "clothes", "pose", "wave", "stretch"].filter((x) => x !== last));
      next = t + (pick === "look" || pick === "shift" ? rand(2, 4) : rand(6, 10));
      if (held === null) IDEAS[(last = pick)]!();
    }
    me.h = yaw;
    me.update(dt);
    r.render(scene, cam);
    if (o.test) box.dataset.yaw = yaw.toFixed(3);
    // a machine that needs longer than a third of its time for this is better off with the picture
    if (++frames > 10) spent += performance.now() - start;
    if (frames === 70 && spent / 60 > 14 && !o.test) o.lost();
  };
  const ro = new ResizeObserver(() => { size(); if (!gone) r.render(scene, cam); });
  ro.observe(box);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!gone) o.lost(); });
  const dispose = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    box.removeEventListener("pointerdown", down);
    box.removeEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel"] as const) box.removeEventListener(n, up);
    me.dispose();
    f.release();
    releaseRamps();
    r.dispose();
    r.forceContextLoss();
    canvas.remove();
  };
  try {
    await r.compileAsync(scene, cam);
    me.h = yaw;
    me.update(0);
    r.render(scene, cam);
  } catch (e) {
    dispose();
    throw e;
  }
  box.append(canvas);
  before = performance.now();
  raf = requestAnimationFrame(frame);

  let want = code;
  return {
    dispose,
    async wear(c) {
      want = c;
      try {
        if (f.wardrobe.missing(c).length && fetched() > MOST) return false;
        await f.need(c);
      } catch {
        return false;
      }
      if (gone || want !== c) return true; // something newer is on its way
      if (me.code !== c) { const was = me.code; me.wear(c); react(was, c); }
      return true;
    },
  };
}
