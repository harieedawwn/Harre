// The rules of one shop, without pictures. Times in seconds.
export const LEN = 122.2, HIDE = 24, FULL = 8, TRAY = 3, BELT = 6, LOCK = 2.5, PACK = 1.3;
const ri = (n) => Math.floor(Math.random() * n), NAMES = ["Hân", "Minh", "Bảo", "Linh", "Khoa", "My", "Phúc", "Trâm", "Đăng", "Vy", "Nam", "Thảo"], LOOKS = ["aodai", "bomber", "gam", "hanbok", "king", "ninja", "rock", "uncle"];
export const S = { on: false, over: false, opt: { skip: false, see: false }, me: "pha" };
let fx = () => {}; export const onFx = (f) => (fx = f);
export const say = (role, text, good) => fx("say", { role, text, good });
let id = 1;
const recipe = () => ({ tea: ri(4), top: ri(4), cov: ri(3) });
const same = (a, b) => a.tea === b.tea && a.top === b.top && a.cov === b.cov;
const all = () => [...S.seat.filter(Boolean), ...S.queue];
function guest() {
  let o; do o = recipe(); while (all().some((c) => same(c, o)));
  const used = new Set(all().map((c) => c.look)), free = LOOKS.filter((l) => !used.has(l)); const real = Math.random() < 0.6;
  return { id: id++, ...o, look: free[ri(free.length)] ?? LOOKS[0], name: real ? NAMES.filter((n) => !all().some((c) => c.name === n))[ri(NAMES.length - 6)] : null, came: S.t, made: null, mood: 0 };
}
const blank = () => ({ id: id++, tea: null, level: 0, top: null, cov: null, covL: 0, place: "make", slot: 0, done: false });
export function reset() {
  Object.assign(S, { on: false, over: false, t: 0, tank: Array(11).fill(4), plug: null, pumping: false, seat: [], queue: [], cups: [], pour: null, squirt: null, q: {}, lock: { kho: 0, pha: 0, giao: 0 }, run: 0, ready: false, sold: 0, money: 0, opp: 0, oppAt: 11, next: 0, again: 0, bot: { kho: {}, pha: {}, giao: {} } });
  for (let i = 0; i < 4; i++) S.seat.push(guest()); S.queue.push(guest(), guest()); S.cups.push(blank());
}
export const at = (p) => S.cups.filter((c) => c.place === p).sort((a, b) => a.slot - b.slot);
export const making = () => S.cups.find((c) => c.place === "make" && !c.bad);
const locked = (r) => S.lock[r] > S.t;
const order = (c) => all().find((g) => !g.made && same(g, c));

// ---------- questions: only a gate between two rooms
const ask = (r) => { S.q[r] = { ok: ri(4), n: (S.q[r]?.n ?? 0) + 1, t: S.t }; fx("ask", { role: r }); };
export function lever(r) {
  if (!S.on || S.q[r]) return false;
  if (locked(r)) return say(r, "Máy đang kẹt, chờ chút"), false;
  if (r === "kho") { if (S.plug == null) return say(r, "Chạm vào một bình để cắm vòi trước"), false; if (S.tank[S.plug] >= FULL) return say(r, "Bình này đầy rồi"), false; S.pumping = true; }
  if (r === "pha") { if (!at("tray").length) return say(r, "Chưa có ly nào trên khay"), false; if (at("belt").length + at("tray").length > BELT) return say(r, "Bàn bên Giao đang đầy"), false; }
  if (r === "giao" && (!S.ready || at("bag").length >= 3)) return say(r), false;
  ask(r); return true;
}
export function answer(r, i) {
  const q = S.q[r]; if (!q) return; const ok = i === q.ok; S.q[r] = null; fx(ok ? "right" : "wrong", { role: r });
  if (!ok) {
    S.lock[r] = S.t + (r === "giao" ? 1 : LOCK); S.pumping = r === "kho" ? false : S.pumping;
    say(r, r === "kho" ? "Sai! Máy bơm kẹt" : r === "pha" ? "Sai! Cửa không mở" : "Sai! Máy nhả ly ra");
    S.ready = r === "giao" ? false : S.ready; if (r === "giao") for (const c of at("mach")) { c.slot = at("belt").length; c.place = "belt"; }
    return;
  }
  if (r === "kho") { S.tank[S.plug] = Math.min(FULL, S.tank[S.plug] + 2); if (S.tank[S.plug] >= FULL) { S.pumping = false; say(r, "Đầy bình!", 1); } else S.again = S.t + 0.3; }
  if (r === "pha") { for (const c of at("tray")) { c.slot = at("belt").length; c.place = "belt"; } fx("slide"); }
  if (r === "giao") { S.ready = false; for (const c of at("mach")) { c.place = "bag"; c.slot = [0, 1, 2].find((i) => !at("bag").some((b) => b !== c && b.slot === i)); } fx("bag"); }
}
// ---------- Kho
export function plug(i) { if (S.q.kho || S.plug === i) return; S.plug = i; S.pumping = false; fx("tap"); }
export function unplug() { S.plug = null; S.pumping = false; S.q.kho = null; }
// ---------- Pha chế
const use = (i) => { if (S.tank[i] < 1) { say("pha", `Hết ${NAME[i].toLowerCase()}! Gọi bạn Kho`); return false; } S.tank[i]--; return true; };
const NAME = ["Trà truyền thống", "Matcha", "Khoai môn", "Socola", "Trân châu", "Pudding", "Thạch", "Dâu", "Kem cheese", "Kem trứng", "Kem tươi"];
export function pourOn(i) { const c = making(); if (!S.on || !c || c.done || S.pour != null) return; if (c.tea != null && (c.tea !== i || c.level >= 0.8)) return say("pha", c.level >= 0.8 ? "Ly đủ trà rồi, thả topping vào" : "Ly này đang rót loại khác"); if (c.tea == null && !use(i)) return; c.tea = i; S.pour = i; fx("pour"); }
export function pourOff() { if (S.pour == null) return; S.pour = null; const c = making(); if (!c) return; if (c.level >= 0.8 && c.level < 0.995) { c.nice = true; say("pha", "Vừa đẹp!", 1); } else if (c.level < 0.8) say("pha", "Chưa tới vạch, rót thêm"); }
export function drop(i) { const c = making(); if (!c || c.done) return false; if (c.level < 0.8) return say("pha", "Rót trà tới vạch trước"), false; if (c.top != null) return say("pha", "Ly có topping rồi"), false; if (!use(4 + i)) return false; c.top = i; fx("drop"); return true; }
export function squirtOn(i) { const c = making(); if (!S.on || !c || c.done || S.squirt != null) return; if (c.top == null) return say("pha", c.level < 0.8 ? "Rót trà trước" : "Thả topping trước"); if (c.cov != null && c.cov !== i) return say("pha", "Ly này đang phủ loại khác"); if (c.cov == null && !use(8 + i)) return; c.cov = i; S.squirt = i; }
export function squirtOff() { S.squirt = null; }
export function trash() { const c = making(); if (!c || c.tea == null) return; S.cups = S.cups.filter((x) => x !== c); S.pour = S.squirt = null; S.cups.push(blank()); fx("drop"); }
function finish(c) {
  c.done = true; S.squirt = null; const g = order(c);
  if (!g) { c.bad = S.t; S.next = S.t + 0.5; fx("wrong", { role: "pha" }); return say("pha", "Không khách nào gọi ly này"); }
  g.made = c.id; fx("lid");
}
// ---------- Giao
export function putIn(c) { if (!S.on || c.place !== "belt") return false; if (at("mach").length || locked("giao")) return say("giao"), false; c.place = "mach"; c.slot = 0; S.run = S.t + PACK; fx("pack"); at("belt").forEach((x, i) => (x.slot = i)); fx("tap"); return true; }
export function takeOut(c) { if (S.run || S.q.giao || c.place !== "mach") return; c.slot = at("belt").length; c.place = "belt"; at("mach").forEach((x, i) => (x.slot = i)); }
export function give(c, k) {
  const g = S.seat[k]; if (!g || g.leave) return false;
  if (!same(g, c)) { g.no = S.t; fx("no"); say("giao", "Không phải ly của mình"); return false; }
  // the same drink twice: whoever stands here gets it
  const o = all().find((x) => x.made === c.id); if (o && o !== g) o.made = g.made; g.made = c.id;
  S.cups = S.cups.filter((x) => x !== c); S.sold++; S.money += 25 + 5 * Math.round(2 * Math.min(1, Math.max(0, (50 - (S.t - g.came)) / 30))) + (c.nice ? 5 : 0); g.leave = S.t; fx("sold", { k }); return true;
}
// ---------- time
export function tick(dt) {
  if (!S.on) return; S.t += dt; const c = making();
  if (S.pour != null && c) { c.level = Math.min(1, c.level + dt / 1.05); if (c.level >= 1) { S.pour = null; say("pha", "Tràn rồi! Vẫn bán được"); } }
  if (S.squirt != null && c) { c.covL = Math.min(1, c.covL + dt / 0.65); if (c.covL >= 1) finish(c); }
  if (c?.done && !c.bad && at("tray").length < TRAY) { c.place = "tray"; c.slot = at("tray").length - 1; S.next = S.t + 0.25; }
  S.cups = S.cups.filter((x) => !x.bad || S.t - x.bad < 0.5);
  if (!S.cups.some((x) => x.place === "make") && S.t >= S.next) S.cups.push(blank());
  if (S.again && S.t >= S.again) { S.again = 0; if (S.pumping && !S.q.kho) ask("kho"); }
  if (S.run && S.t >= S.run) { S.run = 0; S.ready = true; fx("ready"); }
  S.seat.forEach((g, i) => { if (g?.leave && S.t - g.leave > 0.9) { S.seat[i] = S.queue.shift(); S.seat[i].sat = S.t; S.queue.push(guest()); } });
  if (S.t >= S.oppAt) { S.opp++; S.oppAt = S.t + 4.2 + Math.random() * 3.6; }
  for (const r of ["kho", "pha", "giao"]) { const q = S.q[r]; if (q && S.opt.skip && S.me === r && S.t - q.t > 0.25) answer(r, q.ok); else if (S.me !== r) BOT[r](S.bot[r]); }
  if (S.t >= LEN) { S.on = false; S.over = true; S.pour = S.squirt = null; S.q = {}; fx("end"); }
}
// ---------- the two mates you don't play
const wait = (b, s) => (b.u = S.t + s);
const quiz = (r, b) => { const q = S.q[r]; if (!q) return false; if (b.q !== q.n + q.t) { b.q = q.n + q.t; wait(b, 2.3 + Math.random() * 1.7); } else if (S.t >= b.u) { answer(r, Math.random() < 0.88 ? q.ok : (q.ok + 1) % 4); wait(b, 0.4); } return true; };
const need = (i) => all().filter((g) => !g.made && (i < 4 ? g.tea === i : i < 8 ? g.top === i - 4 : g.cov === i - 8)).length;
const BOT = {
  kho(b) {
    if (quiz("kho", b) || S.t < (b.u ?? 0.6) || locked("kho") || S.again) return;
    const best = S.tank.map((v, i) => [v - 1.7 * need(i), i]).filter(([, i]) => S.tank[i] < FULL - 1).sort((a, c) => a[0] - c[0])[0]; if (!best) return;
    if (S.plug == null || S.tank[S.plug] >= FULL || (!S.pumping && !b.in)) { plug(best[1]); b.in = true; return wait(b, 0.8); }
    lever("kho"); b.in = false; wait(b, 0.3);
  },
  pha(b) {
    if (quiz("pha", b) || S.t < (b.u ?? 0.8)) return; const c = making(), tr = at("tray").length;
    if (tr && !locked("pha") && (tr >= TRAY || (tr >= 2 && at("belt").length < 2) || (!at("belt").length && !at("mach").length)) && at("belt").length + tr <= BELT && (!c || c.done || c.tea == null)) { lever("pha"); return wait(b, 0.3); }
    if (!c || c.done) return;
    if (c.tea == null) { const g = all().find((x) => !x.made && S.tank[x.tea] && S.tank[4 + x.top] && S.tank[8 + x.cov]); if (!g) { if (tr && !locked("pha")) lever("pha"); return wait(b, 0.5); } b.g = g; pourOn(g.tea); return; }
    const g = b.g; if (!g || (g.made && g.made !== c.id)) { b.g = null; trash(); return wait(b, 0.4); }
    if (S.pour != null) { if (c.level > 0.9) { pourOff(); wait(b, 0.45); } return; }
    if (c.level < 0.8) return pourOn(c.tea); if (c.top == null) { if (!drop(g.top)) wait(b, 0.8); else wait(b, 0.5); return; }
    if (S.squirt == null) { squirtOn(g.cov); if (S.squirt == null) wait(b, 0.8); }
  },
  giao(b) {
    if (quiz("giao", b) || S.t < (b.u ?? 1) || locked("giao")) return;
    const bag = at("bag")[0]; if (bag && (!S.ready || at("bag").length > 1)) { const k = S.seat.findIndex((g) => g && !g.leave && same(g, bag)); if (k >= 0) give(bag, k); return wait(b, 0.85); }
    const ready = at("belt").filter((c) => S.seat.some((g) => g && !g.leave && same(g, c))), m = at("mach").length;
    if (ready.length && !m) { putIn(ready[0]); return wait(b, 0.4); } if (S.ready && at("bag").length < 3) { lever("giao"); wait(b, 0.3); }
  },
};
reset();
