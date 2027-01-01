import { THREE, ING, MATS as M, H, TOP, make, mesh, rbox, ball, cyl, tor, makeCup, makeBag, makeHand, pile, light, pic } from "./models.js";
import * as G from "./game.js";
const { S, at } = G, $ = (q, e = document) => e.querySelector(q), el = (h) => { const d = document.createElement("div"); d.innerHTML = h; return d.firstElementChild; };
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const WALL = make("#e9a99e", { roughness: 0.75 }), WALL2 = make("#dd968b", { roughness: 0.7 }), TABLE = make("#fbe7e0", { roughness: 0.3 }), EDGE = make("#c96f66", { roughness: 0.4 }), DEEP = make("#a9524c", { roughness: 0.5 }), KNOB = make("#e0353f", { roughness: 0.15 }), OFF = make("#3b2a2a");
const WEDGE = make("#ffb81f"), WOOD = make("#b9793f", { roughness: 0.5 }), SMOKE = new THREE.MeshStandardMaterial({ color: "#6b6668", transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
const LIGHTS = { go: new THREE.MeshBasicMaterial({ color: "#3ddc84" }), no: new THREE.MeshBasicMaterial({ color: "#ff3b3b" }), idle: new THREE.MeshBasicMaterial({ color: "#ffd9a0" }) };

// ---------- sound: Harre's own
const snd = {}; let soundOn = true; const music = new Audio("music.mp3"); music.volume = 0.5;
const FX = { tap: "ui.press-1", right: "duel.right", wrong: "duel.wrong", drop: "split.deal-1", lid: "ph.lock", slide: "ph.wear-2", pack: "pick.cupboard", bag: "split.deal-1", ask: "q.open", end: "race.finish", sold: "duel.right", ready: "ph.lock" };
const play = (k, v = 0.5) => { if (!soundOn || !FX[k]) return; const a = (snd[k] ??= new Audio(FX[k] + ".mp3")); a.volume = v; a.currentTime = 0; a.play().catch(() => {}); };

class View {
  constructor(role) {
    this.role = role; this.root = el(`<section class="ph" data-role="${role}"><div class="top"><svg class="clk" viewBox="0 0 60 60"><circle cx="30" cy="30" r="27"/><g class="tk">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => `<path d="M30 7v${i % 3 ? 3 : 6}" transform="rotate(${i * 30} 30 30)"/>`).join("")}</g><path class="hh" d="M30 32V17"/><path class="mm" d="M30 33V10"/><circle class="pin" cx="30" cy="30" r="3"/></svg><b class="sold"></b></div>${role === "giao" ? "" : '<div class="line"><svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 1Q50 11 100 1"/></svg></div>'}<div class="lbs"></div><div class="fl"></div><div class="q"><p></p><div></div></div><button class="who">Tôi chơi vai này</button>
      <div class="start"><h2>${{ kho: "Kho", pha: "Pha chế", giao: "Giao" }[role]}</h2><p>${{ kho: "Chạm vào bình để cắm vòi, ấn tay bơm xuống. Đừng để bình nào cạn.", pha: "Giữ vòi trà tới vạch, kéo topping vào, giữ bình kem. Kéo cần để gửi đi.", giao: "Bỏ ly vào máy, nút sáng thì bấm. Nhớ trong túi có gì rồi đưa đúng khách." }[role]}</p><button>Chơi vai này</button></div>
      <div class="end"><h2>Đóng cửa</h2><div class="big"></div><p>ly đã bán</p><div class="money"></div><button>Chơi lại</button></div></section>`);
    $("#stage").insertBefore(this.root, $("#cup"));
    const re = (this.re = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })); re.toneMapping = THREE.NeutralToneMapping; this.root.prepend(re.domElement);
    this.sc = new THREE.Scene(); this.lit = light(this.sc, re); this.cam = new THREE.PerspectiveCamera(43, 0.5, 0.1, 40); this.look = { x: 0, y: role === "pha" ? -0.32 : role === "giao" ? -0.12 : 0, z: 8 }; this.cups = new Map(); this.hits = []; this.lbs = []; this.drag = null; this.ray = new THREE.Raycaster(); this.hand = makeHand(); this.hand.position.set(0.9, -3.4, 1.6); this.sc.add(this.hand); this.rest = [0.95, -3.35, 1.5]; this.qn = "";
    this.box(4.6, 9, 0.2, WALL, 0, 0, -2.2); this[role](); this.leverAt(...{ kho: [1.2, -1.72], pha: [1.2, -2.62], giao: [1.08, -1.35] }[role]);
    const c = re.domElement; this.root.addEventListener("pointerdown", (e) => this.down(e)); this.root.addEventListener("pointermove", (e) => this.move(e)); for (const k of ["pointerup", "pointercancel"]) this.root.addEventListener(k, (e) => this.up(e));
    $(".who", this.root).onclick = () => setRole(role); $(".start button", this.root).onclick = () => { setRole(role); begin(); }; $(".end button", this.root).onclick = begin;
    new ResizeObserver(() => this.size()).observe(this.root);
  }
  box(w, h, d, m, x, y, z, e = 0.05) { const o = mesh(rbox(w, h, d, e), m, x, y, z); this.sc.add(o); return o; }
  size() { const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h) return; this.re.setPixelRatio(Math.min(devicePixelRatio, 1.6)); this.re.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = (Math.atan(Math.max(3.2, 1.62 / (w / h)) / 8) * 360) / Math.PI; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; this.place = true; this.cam.position.set(this.look.x, this.look.y + 0.35, this.look.z); this.cam.lookAt(this.look.x, this.look.y, 0); this.cam.updateMatrixWorld(); }
  hit(o, act, d = 0, drag = false) { const m = o.isMesh ? o : mesh(rbox(o.w, o.h, 0.3), OFF, o.x, o.y, o.z); if (!o.isMesh) { m.visible = false; m.ghost = true; this.sc.add(m); } m.act = { act, d, drag }; this.hits.push(m); return m; }
  label(x, y, z, f, c = "lb") { const e = el(`<div class="${c}"></div>`); $(".lbs", this.root).append(e); this.lbs.push({ e, p: new THREE.Vector3(x, y, z), f, t: null }); }
  leverAt(x, y) {
    const g = (this.lev = new THREE.Group()), r = this.role; g.position.set(x, y, 0.5); g.home = x; this.arm = new THREE.Group(); this.lamp = mesh(ball(0.075), LIGHTS.idle, 0, 0.66, 0.1);
    if (r === "kho") { // a pump with a wooden grip
      g.add(mesh(cyl(0.24, 0.28, 0.62), M.steel, 0, -0.38, 0), mesh(cyl(0.3, 0.3, 0.1), M.dark, 0, -0.72, 0), mesh(cyl(0.26, 0.26, 0.08), M.dark, 0, -0.06, 0)); const w = mesh(cyl(0.1, 0.1, 0.72), WOOD, 0, 0.3, 0); w.rotation.z = Math.PI / 2; this.arm.add(mesh(cyl(0.05, 0.05, 0.75), M.steel, 0, -0.05, 0), w); for (const k of [-0.36, 0.36]) this.arm.add(mesh(ball(0.115), M.steel, k, 0.3, 0)); this.lamp.position.set(0, -0.4, 0.28);
    } else if (r === "pha") { // a side arm like a slot machine
      g.add(mesh(rbox(0.3, 0.62, 0.5, 0.08), M.steel, 0.1, -0.15, 0)); const hub = mesh(cyl(0.17, 0.17, 0.5), M.dark, 0.1, -0.1, 0.05); hub.rotation.x = Math.PI / 2; g.add(hub); this.arm.add(mesh(cyl(0.045, 0.06, 0.75), M.steel, 0, 0.36, 0), mesh(ball(0.17), KNOB, 0, 0.78, 0)); this.arm.position.set(0.02, -0.1, 0.32); g.scale.setScalar(0.85); this.lamp.position.set(0.1, -0.36, 0.28);
    } else { // a big push button that lights up
      g.add(mesh(cyl(0.34, 0.38, 0.2), M.steel, 0, 0, 0), mesh(cyl(0.29, 0.29, 0.1), M.dark, 0, 0.1, 0)); this.cap = mesh(cyl(0.245, 0.255, 0.18), make("#14532d", { roughness: 0.2 }), 0, 0.18, 0); this.arm.add(this.cap, mesh(ball(1, 24), this.cap.material, 0, 0.26, 0)); this.arm.children[1].scale.set(0.24, 0.07, 0.24); g.rotation.x = 0.95; this.lamp.visible = false;
    }
    g.add(this.arm, this.lamp); this.sc.add(g); this.pull = 0; this.hit({ x, y, z: 0.9, w: 0.95, h: r === "giao" ? 1.1 : 1.7 }, "lever", 0, true);
    this.puffs = [...Array(7)].map((_, i) => { const p = mesh(ball(0.13, 10), SMOKE); p.visible = false; p.k = i / 7; this.sc.add(p); return p; });
  }
  armPose(dt, T) {
    const a = this.arm, k = this.pull, jam = S.lock[this.role] > S.t, sh = jam && !calm ? Math.sin(T * 55) * 0.02 : 0;
    if (this.role === "kho") a.position.y = 0.34 - 0.42 * (S.pumping && !this.drag ? 0.55 + 0.45 * Math.sin(T * 7) : k); else if (this.role === "pha") a.rotation.x = -0.1 + k * 1.9; else { a.position.y = S.ready ? 0.02 - 0.1 * k : -0.05; this.cap.material.color.set(S.ready ? "#22e06f" : "#14532d"); this.cap.material.emissive.set(S.ready ? "#0c7a38" : "#000000"); }
    this.lev.position.x = this.lev.home + sh; this.lev.rotation.z = sh * 2;
    const from = this.role === "giao" ? [-0.25, -0.75, 0.5] : this.role === "kho" && S.plug != null ? [this.tanks[S.plug].x, this.tanks[S.plug].y + 0.9, 0.3] : [this.lev.home, this.lev.position.y + 0.1, 0.7]; if (jam && !this.sm) this.sm = from; if (!jam) this.sm = null;
    for (const p of this.puffs) { p.visible = jam; if (!jam) continue; const t = (T * 0.9 + p.k) % 1; p.position.set(this.sm[0] + Math.sin(p.k * 40 + t * 3) * 0.2, this.sm[1] + t * 1.1, this.sm[2]); p.scale.setScalar(0.4 + t * 1.6); p.visible = t < 0.92; }
  }
  // ----- the three rooms, seen through the eyes of the player
  kho() {
    this.tanks = []; const X = [-1.14, -0.38, 0.38, 1.14];
    for (let i = 0; i < 11; i++) {
      const row = i < 4 ? 0 : i < 8 ? 1 : 2, x = row < 2 ? X[i % 4] : [-1.14, -0.4, 0.34][i - 8], y = [0.62, -0.72, -2.06][row];
      const g = new THREE.Group(); g.position.set(x, y, 0); const c = i === 10 ? "#ffffff" : ING[i].c, f = mesh(cyl(0.265, 0.265, 1), make(c, { roughness: 0.22 })), p = pile(i); p.scale.setScalar(i > 7 ? 0.52 : 0.85);
      const gl = mesh(cyl(0.3, 0.3, 0.86), M.glass, 0, 0.43, 0); gl.renderOrder = 3; g.add(f, p, gl, mesh(cyl(0.33, 0.33, 0.07), M.steel, 0, 0.02, 0), mesh(cyl(0.33, 0.33, 0.08), M.steel, 0, 0.88, 0), mesh(cyl(0.09, 0.11, 0.1), DEEP, 0, 0.96, 0)); const ring = mesh(tor(0.34, 0.035), LIGHTS.go, 0, 0.02, 0); g.add(ring); this.sc.add(g);
      this.tanks.push({ g, f, p, ring, v: 4, x, y }); this.hit({ x, y: y + 0.42, z: 0.35, w: 0.74, h: 1.2 }, "tank", i);
    }
    for (const y of [0.55, -0.79, -2.13]) { this.box(3.3, 0.1, 0.9, TABLE, 0, y, -0.1, 0.03); this.box(3.3, 0.08, 0.1, EDGE, 0, y - 0.07, 0.3, 0.03); }
    this.noz = new THREE.Group(); this.noz.add(mesh(cyl(0.12, 0.09, 0.3), M.dark, 0, 0, 0), mesh(cyl(0.15, 0.15, 0.08), KNOB, 0, 0.1, 0)); this.sc.add(this.noz); this.hoseM = make("#3b3d46", { roughness: 0.35 }); this.hose = mesh(ball(0.01, 6), this.hoseM); this.sc.add(this.hose); this.np = new THREE.Vector3(-0.2, -2.9, 1); this.rest = [0.1, -3.5, 1.6];
  }
  pha() {
    this.box(3.7, 0.16, 1.5, TABLE, 0, -0.72, -0.2, 0.05); this.box(3.7, 3, 0.3, EDGE, 0, -2.3, 0.25, 0.05); this.box(3.7, 0.12, 1.1, TABLE, 0, -1.72, 0.55, 0.04); this.box(3.7, 0.12, 1.1, TABLE, 0, -2.85, 0.8, 0.04);
    this.box(3.5, 0.36, 0.66, M.steel, 0, 1.1, -0.1, 0.08); this.taps = []; const X = [-1.14, -0.38, 0.38, 1.14]; this.tapX = X;
    X.forEach((x, i) => { const g = mesh(cyl(0.27, 0.27, 0.72), M.glass, x, 1.62, 0), d = mesh(cyl(0.235, 0.235, 1), make(ING[i].c, { roughness: 0.2 }), x, 1.3, 0), s = mesh(cyl(0.075, 0.1, 0.3), M.dark, x, 0.86, 0.1); g.renderOrder = 3; d.v = 4; this.sc.add(g, d, s, mesh(cyl(0.3, 0.3, 0.07), M.steel, x, 1.99, 0), mesh(ball(0.09), DEEP, x, 0.97, 0.3)); this.taps.push(d); this.hit({ x, y: 1.35, z: 0.1, w: 0.76, h: 1.4 }, "tap", i); this.label(x, 1.2, 0.3, () => S.tank[i], "led"); });
    this.stream = mesh(cyl(0.05, 0.045, 1), M.tea[0]); this.sc.add(this.stream); this.topIn = [];
    X.forEach((x, i) => { const o = new THREE.Group(); o.position.set(x, -1.5, 0.7); const p = pile(4 + i); p.scale.setScalar(0.92); p.position.y = 0.1; o.add(mesh(cyl(0.34, 0.24, 0.24), make("#ffffff", { roughness: 0.2 }), 0, 0, 0), p); this.sc.add(o); this.topIn.push(p); this.hit({ x, y: -1.4, z: 0.9, w: 0.76, h: 0.85 }, "top", i, true); });
    this.can = []; [-1.16, -0.42, 0.32].forEach((x, i) => { const o = new THREE.Group(), f = mesh(cyl(0.19, 0.19, 1), make(["#ffd75e", "#4a322a", "#ffffff"][i], { roughness: 0.3 })), b = mesh(cyl(0.22, 0.22, 0.62), M.glass, 0, 0.33, 0), e = pile(8 + i); b.renderOrder = 3; e.scale.setScalar(0.42); e.position.set(0, 0.2, 0.26); o.f = f; f.v = 4; o.add(f, b, e, mesh(cyl(0.07, 0.22, 0.14), M.steel, 0, 0.71, 0), mesh(cyl(0.035, 0.07, 0.2), [WEDGE, M.cookie, KNOB][i], 0, 0.86, 0), mesh(cyl(0.235, 0.235, 0.05), M.steel, 0, 0.02, 0)); o.position.set(x, -2.8, 0.95); o.home = [x, -2.8, 0.95]; this.sc.add(o); this.can.push(o); this.hit({ x, y: -2.4, z: 1.1, w: 0.72, h: 1.05 }, "cov", i); });
    this.door = this.box(0.1, 1.05, 0.8, M.steel, 1.62, -0.1, -0.95); this.box(3.5, 0.1, 0.7, M.dark, 0, -0.58, -1.15, 0.03); this.rest = [0.75, -3.6, 1.9];
    this.mark = mesh(tor(0.445, 0.012), KNOB, 0, 0, 0); this.sc.add(this.mark);
  }
  giao() {
    this.box(3.9, 2.6, 0.1, make("#f7d9cf", { roughness: 0.9 }), 0, 1.5, -2); this.box(3.9, 0.2, 1, TABLE, 0, 0.28, -0.35, 0.05); this.box(3.9, 1, 0.3, EDGE, 0, -0.3, -0.4, 0.05); this.guests = []; const tl = new THREE.TextureLoader(); this.tex = {};
    for (const n of ["aodai", "bomber", "gam", "hanbok", "king", "ninja", "rock", "uncle"]) this.tex[n] = tl.load(`k-${n}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.r = t.image.width / t.image.height; });
    for (let k = 0; k < 4; k++) { const x = -1.2 + k * 0.8, o = mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }), x, 1, -1); this.sc.add(o); this.guests.push({ o, x }); this.hit({ x, y: 1.25, z: -0.6, w: 0.84, h: 2.3 }, "guest", k); const b = el('<div class="bub"><img alt=""><span></span></div>'); $(".lbs", this.root).append(b); this.guests[k].b = b; }
    this.box(3.9, 3, 0.3, DEEP, 0, -3.3, -0.1); this.box(3.9, 0.12, 1, M.dark, 0, -2.86, 0.6, 0.03); this.box(1.9, 0.14, 1.1, TABLE, -0.25, -2.02, 0.2, 0.04);
    const g = (this.mc = new THREE.Group()); g.position.set(-0.4, -1.95, 0.15); this.rolls = []; g.add(mesh(rbox(1.7, 0.24, 1, 0.07), M.steel, 0, 0.12, 0), mesh(rbox(1.7, 0.3, 1, 0.1), EDGE, 0, 1.52, 0), mesh(rbox(0.26, 1.3, 0.95, 0.07), M.steel, -0.72, 0.8, 0), mesh(rbox(0.26, 1.3, 0.95, 0.07), M.steel, 0.72, 0.8, 0), mesh(rbox(1.3, 1.25, 0.05, 0.02), WALL2, 0, 0.8, -0.44), mesh(cyl(0.3, 0.33, 0.07), M.dark, 0, 0.27, 0));
    for (const k of [-0.47, 0.47]) { const o = mesh(cyl(0.085, 0.085, 1.05), M.kraft, k, 0.8, 0.02); g.add(o); this.rolls.push(o); } this.wrap = mesh(rbox(0.62, 0.8, 0.56, 0.05), M.kraft, 0, 0.3, 0); this.press1 = new THREE.Group(); this.press1.add(mesh(cyl(0.05, 0.05, 0.7), M.steel, 0, 0.35, 0), mesh(rbox(0.5, 0.1, 0.4, 0.04), KNOB, 0, 0, 0)); this.prog = [0, 1, 2, 3, 4].map((i) => { const o = mesh(ball(0.05), LIGHTS.idle, -0.4 + i * 0.2, 1.52, 0.52); g.add(o); return o; }); this.glass = mesh(rbox(1.2, 1.22, 0.04, 0.015), M.glass, 0, 0.8, 0.48); this.glass.renderOrder = 5; g.add(this.wrap, this.press1, this.glass); this.sc.add(g); this.hit({ x: -0.4, y: -1.15, z: 0.6, w: 1.75, h: 1.6 }, "mach");
    this.rest = [0.95, -3.7, 1.9];
  }
  // ----- where a cup stands in this room
  spot(c) {
    const k = c.slot; if (this.role === "pha") { if (c.place === "make") return [S.pour != null ? this.tapX[S.pour] : 0, -0.63, 0.12, 0.98]; if (c.place === "tray") return [-1.38 + k * 0.42, -0.52, -0.95, 0.52]; if (c.place === "belt") return [2.6, -0.52, -0.95, 0.52]; return null; }
    if (this.role === "giao") { if (c.place === "belt") return [-1.33 + k * 0.5, -2.8, 0.75, 0.58]; if (c.place === "mach") return [-0.4, -1.63, 0.17, 0.6]; if (c.place === "bag") return [[-1.15, -0.4, 0.95][k] ?? 0, k === 1 ? -0.3 : -0.36, 0.75, 0.52]; return null; } return null;
  }
  point(e) { const b = this.root.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); }
  world(p, z) { this.ray.setFromCamera(p, this.cam); const o = this.ray.ray, k = (z - o.origin.z) / o.direction.z; return o.at(k, new THREE.Vector3()); }
  find(p) { this.ray.setFromCamera(p, this.cam); for (const h of this.hits) h.visible = true; const r = this.ray.intersectObjects(this.hits, false)[0]; for (const h of this.hits) if (h.ghost) h.visible = false; return r?.object.act; }
  near(p, place, R = 0.42) { let best = null, d = R; for (const c of at(place)) { const s = this.spot(c), w = this.world(p, s[2]), q = Math.hypot(w.x - s[0], (w.y - s[1] - 0.4) * 0.75); if (q < d) { d = q; best = c; } } return best; }
  down(e) {
    if (e.target.closest("button,.q,.start,.end") || !S.on || S.me !== this.role || this.drag) return; this.root.setPointerCapture?.(e.pointerId); const p = this.point(e); this.press = p;
    if (this.role === "giao") for (const pl of ["bag", "belt", "mach"]) { const c = this.near(p, pl); if (c) { if (pl === "mach") break; this.drag = { k: "cup", c, p, p0: p, pl }; return play("tap", 0.25); } }
    const a = this.find(p); if (!a) return; if (a.act === "lever") { this.drag = { k: "lever", p, p0: p }; if (this.role === "giao") { this.pull = 1; G.lever("giao"); play("tap", 0.4); } } else if (a.act === "tank") G.plug(a.d); else if (a.act === "tap") { G.pourOn(a.d); this.drag = { k: "pour", p }; } else if (a.act === "cov") { G.squirtOn(a.d); this.drag = { k: "cov", p }; }
    else if (a.act === "top") { const m = pile(4 + a.d); m.scale.setScalar(0.8); this.sc.add(m); this.drag = { k: "top", d: a.d, m, p, p0: p }; }
  }
  move(e) { const p = this.point(e); this.press = e.buttons ? p : null; const d = this.drag; if (!d) return; d.p = p; if (d.k === "lever" && this.role !== "giao") { this.pull = Math.min(1, Math.max(0, (d.p0.y - p.y) / 0.16)); if (this.pull >= 1 && !d.done) { d.done = true; G.lever(this.role); play("tap", 0.4); } } }
  up() {
    const d = this.drag; this.drag = null; this.press = null; if (!d) return; if (d.k === "pour") G.pourOff(); if (d.k === "cov") G.squirtOff();
    const tap = d.p0 && Math.hypot(d.p.x - d.p0.x, d.p.y - d.p0.y) < 0.05;
    if (d.k === "top") { this.sc.remove(d.m); const w = this.world(d.p, 0.3); if (tap || (Math.abs(w.x) < 0.95 && w.y > -1.15 && w.y < 1.3)) G.drop(d.d); }
    if (d.k === "cup") { const w = this.world(d.p, 0.5); if (d.pl === "belt" && (tap || (w.y > -2.3 && w.y < -0.4))) G.putIn(d.c); else if (d.pl === "bag" && !tap && w.y > 0.1) { const k = Math.round((this.world(d.p, -1).x + 1.2) / 0.8); G.give(d.c, Math.min(3, Math.max(0, k))); } }
  }
  hud() {
    const q = S.q[this.role], R = this.root, k = S.t / G.LEN, m = 480 + k * 840, c = (this.ck ??= [$(".hh", R), $(".mm", R), $(".clk", R), $(".sold", R)]), st = S.t > G.LEN - G.HIDE && !S.over ? "" : String(S.sold);
    c[0].style.transform = `rotate(${m / 2}deg)`; c[1].style.transform = `rotate(${m * 6}deg)`; c[2].toggleAttribute("data-late", S.on && S.t > G.LEN - 16); if (c[3]._t !== st) { c[3]._t = st; c[3].textContent = st; }
    const key = q ? `${q.t}:${q.ok}` : ""; if (key !== this.qn) { this.qn = key; const Q = $(".q", R); Q.toggleAttribute("data-on", !!q); if (q) { $("p", Q).textContent = "Câu hỏi thử: chọn Đúng"; const box = $("div", Q); box.replaceChildren(...[0, 1, 2, 3].map((i) => { const b = el(`<button><b>${"ABCD"[i]}</b>${i === q.ok ? "Đúng" : "Sai"}</button>`); b.onpointerdown = () => S.me === this.role && G.answer(this.role, i); return b; })); } }
    const O = (this.od ??= $(".line", R)); if (O) { // notes on a string: done ones run off to the right, the rest move up
      const l = [...S.seat, ...S.queue].filter((g) => !g.leave && !g.made).sort((a, b) => a.id - b.id).slice(0, 5), key = l.map((g) => g.id).join(); if (key !== this.ok) { this.ok = key; const N = (this.notes ??= new Map()); for (const [id, e] of N) if (!l.some((g) => g.id === id)) { N.delete(id); e.dataset.go = ""; setTimeout(() => e.remove(), 650); }
        l.forEach((g, i) => { let e = N.get(g.id); if (!e) { e = el(`<div class="nt"><img src="${pic("cup", g)}" alt=""></div>`); e.style.setProperty("--x", 5.6); e.style.setProperty("--r", ((g.id * 37) % 7) - 3 + "deg"); O.append(e); N.set(g.id, e); e.offsetWidth; } e.style.setProperty("--x", i); e.style.setProperty("--y", 7 - Math.abs(i - 2) * 3 + "px"); }); } }
    const v = new THREE.Vector3(), xy = (p) => { v.copy(p).project(this.cam); return [(v.x + 1) * 0.5 * this.w, (1 - v.y) * 0.5 * this.h]; }, mv = this.role === "kho" || this.place;
    for (const l of this.lbs) { const o = l.f(), t = o.t ?? o; if (t !== l.t) { l.t = t; l.e.textContent = t; l.e.style.display = t ? "" : "none"; } l.e.toggleAttribute("data-low", !!o.low); if (mv) { const [x, y] = xy(l.p); l.e.style.left = (this.role === "pha" ? Math.min(this.w - 44, Math.max(46, x)) : x) + "px"; l.e.style.top = y + "px"; } }
    if (this.guests) this.guests.forEach((u, k) => { const g = S.seat[k], b = u.b, id = g && !g.leave ? g.id : 0; if (b._id !== id) { b._id = id; b.style.display = id ? "" : "none"; if (id) { b.children[0].src = pic("cup", g); b.children[1].textContent = g.name ?? ""; } } b.toggleAttribute("data-no", !!g?.no && S.t - g.no < 0.5); if (this.place) { const [x, y] = xy(new THREE.Vector3(u.x, 1.72, -1)); b.style.left = x + "px"; b.style.top = y + "px"; } });
    this.place = false;
  }
  frame(dt, T) {
    if (!this.w || !this.root.offsetParent) return; const r = this.role, q = S.q[r], k = Math.min(1, S.t / G.LEN);
    // the day goes by: morning, afternoon, evening
    const e = Math.max(0, (k - 0.55) / 0.45); this.lit.sun.color.setRGB(1, 0.95 - 0.3 * e, 0.9 - 0.45 * e); this.lit.sun.intensity = 2.1 - 1.1 * e; this.lit.hemi.intensity = 0.9 - 0.35 * e; this.sc.environmentIntensity = 0.55 - 0.15 * e;
    let L = [0, r === "pha" ? -0.32 : r === "giao" ? -0.12 : 0, 8]; if (r === "kho" && q && S.plug != null) { const t = this.tanks[S.plug]; L = [t.x * 0.75, t.y - 0.75, 5.2]; } const pr = this.press && S.on ? this.press : null; if (pr && !q) { L[0] += pr.x * 0.1; L[1] += pr.y * 0.07; L[2] -= 0.18; } if (this.hitT > T) L[0] += Math.sin(T * 60) * 0.07; const l = this.look; l.x = ease(l.x, L[0], 9, dt); l.y = ease(l.y, L[1], 9, dt); l.z = ease(l.z, L[2], 9, dt); this.cam.position.set(l.x + (calm ? 0 : Math.sin(T * 0.7) * 0.03), l.y + 0.35, l.z); this.cam.lookAt(l.x, l.y, 0);
    if (this.drag?.k !== "lever") this.pull = ease(this.pull, q || (r === "kho" && S.pumping) ? 1 : 0, 12, dt); this.armPose(dt, T); this.lamp.material = S.lock[r] > S.t ? LIGHTS.no : this.pull > 0.5 ? LIGHTS.go : LIGHTS.idle;
    if (r === "kho") this.fKho(dt, T); if (r === "pha") this.fPha(dt, T); if (r === "giao") this.fGiao(dt, T);
    for (const c of S.cups) { const s = this.spot(c); let o = this.cups.get(c.id); if (!s) { if (o) { this.sc.remove(o.g); this.cups.delete(c.id); } continue; } const bag = c.place === "bag"; if (!o || o.bag !== bag) { if (o) this.sc.remove(o.g); o = { g: bag ? makeBag() : makeCup(), bag }; this.cups.set(c.id, o); this.sc.add(o.g); o.g.position.set(...(bag ? [-0.4, -1.6, 0.6] : r === "giao" ? [-2.6, s[1], s[2]] : [s[0], s[1] + 0.3, s[2]])); o.g.scale.setScalar(s[3] * 0.4); o.s = s[3] * 0.4; }
      o.g.look(c, S.opt.see); let [x, y, z, w] = s; if (this.drag?.k === "cup" && this.drag.c === c) { const p = this.world(this.drag.p, 1); x = p.x; y = p.y - 0.35; z = 1; w *= 1.12; }
      const f = this.drag?.c === c ? 30 : 13; o.g.position.set(ease(o.g.position.x, x, f, dt), ease(o.g.position.y, y, f, dt), ease(o.g.position.z, z, f, dt)); o.s = ease(o.s, c.bad ? 0.05 : w, 12, dt); const sq = S.squirt != null && c.place === "make" ? Math.sin(T * 40) * 0.012 : 0; o.g.scale.set(o.s * (1 - sq), o.s * (1 + sq), o.s * (1 - sq)); if (c.place === "make") o.g.rotation.y = Math.sin(T * 0.6) * 0.3; }
    for (const [id, o] of this.cups) if (!S.cups.some((c) => c.id === id)) { this.sc.remove(o.g); this.cups.delete(id); }
    const h = this.hand, p = this.press && S.on ? this.world(this.press, 1.7) : null, t = p ? [p.x + 0.12, p.y - 0.3, 1.7] : this.hp ?? (this.handT > T ? [h.position.x, h.position.y, h.position.z] : this.rest); if (p) this.handT = T + 0.35; h.position.set(ease(h.position.x, t[0], 16, dt), ease(h.position.y, t[1], 16, dt), ease(h.position.z, t[2], 16, dt));
    this.hud(); this.re.render(this.sc, this.cam);
  }
  fKho(dt, T) {
    this.tanks.forEach((t, i) => { t.v = ease(t.v, S.tank[i], 7, dt); const h = Math.max(0.02, (t.v / G.FULL) * 0.78); t.f.scale.y = h; t.f.position.y = 0.05 + h / 2; t.p.position.y = 0.05 + h; t.p.visible = i > 3 && t.v > 0.4; const on = S.plug === i; t.ring.visible = on; t.g.position.x = t.x + (on && S.pumping && !calm ? Math.sin(T * 50) * 0.008 : 0); });
    const a = S.plug == null ? null : this.tanks[S.plug], n = this.np, x = a ? a.x : 0, y = a ? a.y + 1.05 : -2.95, z = a ? 0.02 : 1.1; n.set(ease(n.x, x, 11, dt), ease(n.y, y, 11, dt), ease(n.z, z, 11, dt)); this.noz.position.copy(n); this.noz.rotation.z = a ? 0 : 0.5; this.hp = a ? null : [0.06, -3.15, 1.25];
    const s = `${n.x.toFixed(2)}${n.y.toFixed(2)}${n.z.toFixed(2)}`; if (s !== this.hs) { this.hs = s; this.hose.geometry.dispose(); this.hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(n.x, n.y + 0.14, n.z), ...(S.plug == null ? [new THREE.Vector3(n.x - 0.5, n.y + 0.25, n.z)] : [new THREE.Vector3(n.x - 0.2, n.y + 0.34, n.z + 0.35), new THREE.Vector3((n.x - 1.7) / 2, n.y + 0.2, 0.75)]), new THREE.Vector3(-1.72, n.y * 0.5 - 1.2, 0.95), new THREE.Vector3(-1.5, -3.9, 1.1)]), 28, 0.07, 8); this.hose.position.set(0, 0, 0); }
  }
  fPha(dt) {
    const c = G.making(), s = this.stream, i = S.pour; s.visible = i != null; if (i != null && c) { const y = -0.6 + c.level * TOP * H; s.material = M.tea[i]; s.position.set(this.tapX[i], (0.74 + y) / 2, 0.1); s.scale.y = Math.max(0.05, 0.74 - y); }
    this.taps.forEach((d, k) => { d.v = ease(d.v, S.tank[k], 6, dt); d.scale.y = Math.max(0.01, (d.v / G.FULL) * 0.66); d.position.y = 1.28 + d.scale.y / 2; }); this.topIn.forEach((p, k) => p.children.forEach((o, j) => (o.visible = j < S.tank[4 + k] + (S.tank[4 + k] > 7 ? 1 : 0)))); this.can.forEach((b, k) => { const f = b.f; f.v = ease(f.v, S.tank[8 + k], 6, dt); f.scale.y = Math.max(0.01, (f.v / G.FULL) * 0.58); f.position.y = 0.04 + f.scale.y / 2; });
    const o = c && this.cups.get(c.id); this.mark.visible = !!o && !c.done && c.level < 0.8; if (o) this.mark.position.set(o.g.position.x, o.g.position.y + 0.92 * TOP * H * 0.98, o.g.position.z);
    this.can.forEach((b, k) => { const on = S.squirt === k && c, [x, y, z] = on ? [0.05, 1.35, 0.25] : b.home; b.position.set(ease(b.position.x, x, 16, dt), ease(b.position.y, y, 16, dt), ease(b.position.z, z, 16, dt)); b.rotation.z = ease(b.rotation.z, on ? Math.PI : 0, 16, dt); });
    if (this.drag?.k === "top") { const w = this.world(this.drag.p, 1.1); this.drag.m.position.set(w.x, w.y, 1.1); }
    this.door.position.y = ease(this.door.position.y, S.cups.some((k) => k.place === "belt" && (this.cups.get(k.id)?.g.position.x ?? 9) < 2.2) ? 1.2 : -0.1, 12, dt);
  }
  fGiao(dt, T) {
    const run = S.run ? 1 - (S.run - S.t) / G.PACK : S.ready ? 1 : 0; this.wv = S.run ? run : ease(this.wv ?? 0, run, 14, dt); const w = this.wv; this.wrap.visible = w > 0.03; this.wrap.scale.y = Math.max(0.02, Math.min(1, w * 1.25)); this.wrap.position.y = 0.3 + this.wrap.scale.y * 0.4; this.press1.position.y = 1.32 - 0.2 * Math.max(0, Math.sin(Math.min(1, Math.max(0, (w - 0.7) / 0.3)) * Math.PI)); this.rolls.forEach((o) => { if (S.run) o.rotation.y += dt * 14; }); this.prog.forEach((o, i) => (o.material = S.lock.giao > S.t ? LIGHTS.no : w > (i + 0.5) / 5 ? LIGHTS.go : LIGHTS.idle)); this.glass.position.y = ease(this.glass.position.y, at("mach").length ? 0.8 : 1.75, 12, dt); this.glass.visible = this.glass.position.y < 1.5; const jam = S.lock.giao > S.t; this.mc.position.x = -0.4 + (calm ? 0 : jam ? Math.sin(T * 60) * 0.035 : S.run ? Math.sin(T * 46) * 0.008 : 0); this.mc.rotation.z = jam && !calm ? Math.sin(T * 31) * 0.02 : 0;
    this.guests.forEach((u, k) => { const g = S.seat[k], t = this.tex[g?.look]; if (!g || !t?.r) return; if (u.o.material.map !== t) { u.o.material.map = t; u.o.material.needsUpdate = true; } const h = 1.42, a = g.leave ? S.t - g.leave : 0, n = Math.max(0, 1 - (S.t - (g.sat ?? -9)) / 0.35), no = g.no && S.t - g.no < 0.5 ? Math.sin((S.t - g.no) * 34) * 0.06 : 0; u.o.scale.set(h * t.r, h, 1); u.o.position.set(u.x + no + Math.max(0, a - 0.45) * 6, 0.98 + (a ? Math.abs(Math.sin(a * 9)) * 0.16 : Math.sin(T * 1.6 + k) * 0.012) - n * 1.4, -1); });
  }
}

// ---------- look at the cup
const show = { look: { tea: 1, top: 0, cov: 0, level: 1, covL: 1, done: true }, a: 0, v: 0.5 };
function cupRoom() {
  const box = $("#cup"), re = new THREE.WebGLRenderer({ antialias: true }); re.toneMapping = THREE.NeutralToneMapping; box.prepend(re.domElement); const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30), cup = makeCup(); light(sc, re); sc.background = new THREE.Color("#e7a79c"); sc.add(cup, mesh(cyl(0.85, 0.9, 0.14, 48), TABLE, 0, -0.07, 0), mesh(cyl(0.95, 1, 0.1, 48), EDGE, 0, -0.17, 0));
  new ResizeObserver(() => { const w = box.clientWidth, h = box.clientHeight; if (!w) return; re.setPixelRatio(Math.min(devicePixelRatio, 2)); re.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }).observe(box);
  let d = null; box.onpointerdown = (e) => { if (!e.target.closest("button")) d = e.clientX; }; box.onpointermove = (e) => { if (d != null) { show.v = (e.clientX - d) * 0.5; d = e.clientX; show.a += show.v * 0.02; } }; box.onpointerup = box.onpointerleave = () => (d = null);
  const P = $("#pick"), rows = [["tea", 0, 4], ["top", 4, 4], ["cov", 8, 3]]; const draw = () => P.replaceChildren(...rows.map(([k, o, n]) => { const r = el("<div></div>"); for (let i = 0; i < n; i++) { const b = el(`<button aria-pressed="${show.look[k] === i}">${ING[o + i].n}</button>`); b.onclick = () => { show.look[k] = i; draw(); }; r.append(b); } return r; })); draw();
  return (dt) => { if (d == null) show.v = ease(show.v, 0.5, 2, dt); if (d == null) show.a += show.v * dt; const y = cam.aspect < 0.8 ? 7.4 : 5.4; cam.position.set(0, 1.5, y); cam.lookAt(0, 0.42, 0); cup.rotation.y = show.a; cup.look(show.look); re.render(sc, cam); };
}

// ---------- page
const views = ["kho", "pha", "giao"].map((r) => new View(r)), cupFrame = cupRoom();
function setRole(r) { const cup = r === "cup"; document.body.dataset.tab = cup ? "cup" : "play"; if (!cup) S.me = r; for (const b of document.querySelectorAll("#roles button")) b.setAttribute("aria-pressed", b.dataset.r === r); for (const v of views) { v.root.toggleAttribute("data-me", v.role === S.me); v.drag = v.press = null; v.size(); } S.pour = S.squirt = null; if (S.bot) S.bot[S.me] = {}; }
function begin() { G.reset(); S.on = true; document.body.removeAttribute("data-over"); document.body.dataset.run = ""; music.currentTime = 0; music.muted = !soundOn; music.play().catch(() => {}); }
G.onFx((k, d = {}) => {
  const v = views.find((v) => v.role === d.role), T = performance.now() / 1000;
  if (k === "say") { if (!d.good && v) v.hitT = T + 0.16; return; }
  if (v && (k === "right" || k === "wrong")) { const f = $(".fl", v.root); f.dataset.k = ""; f.offsetWidth; f.dataset.k = k; if (k === "wrong") v.hitT = T + 0.35; }
  if (k === "end") { document.body.dataset.over = ""; document.body.removeAttribute("data-run"); for (const v of views) { $(".big", v.root).textContent = S.sold; $(".money", v.root).textContent = (S.money * 1000).toLocaleString("vi-VN") + "đ"; } }
  if (!d.role || d.role === S.me) play(k, { ask: 0.25, tap: 0.3, slide: 0.35 }[k]);
});
for (const b of document.querySelectorAll("#roles button")) b.onclick = () => setRole(b.dataset.r);
const tog = (id, f) => ($(id).onclick = () => { const b = $(id), on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); f(on); });
tog("#see", (v) => (S.opt.see = v)); tog("#skip", (v) => (S.opt.skip = v)); tog("#snd", (v) => { soundOn = v; music.muted = !v; }); $("#again").onclick = () => { if (document.body.dataset.tab === "cup") setRole(S.me); begin(); };
setRole("pha"); $("#load").remove();
let last = performance.now(), n = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; n++; if (document.hidden) return;
  if (document.body.dataset.tab === "cup") return cupFrame(dt); G.tick(dt);
  views.forEach((v, i) => { v.acc = (v.acc ?? 0) + dt; if (v.role === S.me || (n + i) % 3 === 0) { v.frame(Math.min(0.1, v.acc), t / 1000); v.acc = 0; } });
}
requestAnimationFrame(loop); document.addEventListener("visibilitychange", () => (document.hidden ? music.pause() : S.on && music.play().catch(() => {})));
window.__t = { S, G, views, setRole, begin };
