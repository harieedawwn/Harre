/** Dev views for the picker: `wide`, `at`, `spots` (thumbnails) and `game` = the real host screen on the real reducer with a clock we hold. */
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { crowdSlots, picker, type MapId, type PickerHostView, type RoomEvent } from "@harre/core";
import * as THREE from "three";
import { Stage3D } from "../stage";
import { MapScene } from "../maps";
import { AvatarFactory } from "../avatars";
import { codeFor } from "./code";
import type { PickerWorld } from "../../host/picker/world";

const NAMES = ["Nguyễn Thị Phương Thảo", "Lê Văn Bình", "Trần Gia Hân", "Phạm Minh Khôi", "Đỗ Ngọc Ánh", "Vũ Đức Anh", "Bùi Khánh Linh", "Hoàng Nhật Minh", "Ngô Bảo Châu", "Đặng Tuấn Kiệt", "Lý Thu Hà", "Mai Quốc Huy", "Phan Thanh Trúc", "Trịnh Hải Đăng", "Dương Yến Nhi", "Cao Tiến Dũng", "Hồ Mỹ Duyên", "Tạ Quang Vinh", "Châu Gia Bảo", "Đinh Thùy Dương", "Lương Xuân Mai", "Trương Công Phượng", "Nguyễn Hà My", "Võ Thành Đạt", "Lâm Tường Vy", "Nguyễn Đăng Khoa", "Phùng Bảo Ngọc", "Trần Quỳnh Anh", "Lê Hoàng Long", "Đoàn Kim Ngân", "Hà Trung Hiếu", "Vương Tú Uyên", "Nguyễn Phúc Lâm", "Thái An Nhiên", "Kiều Minh Quân", "Phạm Thùy Trang", "Lê Nhật Nam", "Trần Diệu Anh", "Bùi Anh Thư", "Nguyễn Chí Thanh", "Đào Hương Giang", "Lưu Gia Huy", "Tô Bích Phương", "Trần Hữu Phước", "Nguyễn Thảo Vy"];

export async function run(view: string, q: URLSearchParams): Promise<void> {
  if (view === "game") return game(q);
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0";
  document.body.append(el);
  const st = new Stage3D(el, { perf: q.has("perf") });
  st.run(false);
  st.setLevel(2);
  st.director.drift = 0;
  if (q.has("ss")) {
    st.renderer.setPixelRatio(devicePixelRatio);
    st.renderer.setSize(innerWidth, innerHeight, false);
  }
  const map = await MapScene.load((q.get("map") ?? "yard") as MapId);
  st.scene.add(map.group);
  const n = Number(q.get("n") ?? 0);
  if (n) {
    const f = await AvatarFactory.load();
    crowdSlots(map.data).slice(0, n).forEach((p, i) => {
      const a = f.spawn(codeFor(`p${i}`), "x", { id: `p${i}`, kind: q.has("shadow") ? "shadow" : "kid" });
      a.onGround = map.y;
      a.place(p.x, p.z, Math.sin(i * 7) * 0.9);
      a.update(0);
      st.scene.add(a.root);
    });
  }
  if (q.has("zfight")) {
    // a deliberate mistake for flicker.mjs to catch: two sheets in exactly the same plane
    for (const [color, turn] of [[0x2040a0, 0], [0xffffff, 0.5]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2).rotateY(turn), new THREE.MeshBasicMaterial({ color }));
      m.position.set(0.5, 1.5, 2);
      m.rotation.set(0.21, 0, 0.13);
      st.scene.add(m);
    }
  }
  const b = map.data.bounds;
  const wide = () => st.director.cut(st.director.fit(b.x0 - 0.3, b.x1 + 0.3, b.z0, b.z1 + 0.4, 3.4, Number(q.get("el") ?? 33), 26));
  const g = window as unknown as Record<string, unknown>;
  // the same drift for tools/3d/flicker.mjs: camera slides, the world stands still
  g.nudge = (mm: number) => {
    st.camera.position.x += mm / 1000;
    st.camera.updateMatrixWorld();
    st.render();
  };
  g.spot = (i: number) => {
    if (i < 0) wide();
    else {
      const s = map.data.spots[i]!;
      st.director.cut({ at: new THREE.Vector3(s.x, map.y(s.x, s.z) + Math.min(s.h, 2.2) * 0.46, s.z), az: s.id === "bins" ? -20 : 14, el: 22, d: 2.7 + Math.min(s.h, 2.4) * 1.5, fov: 30 });
    }
    st.render();
  };
  if (view === "at") {
    const [x, y, z] = (q.get("at") ?? "0,0.6,0").split(",").map(Number);
    st.director.cut({ at: new THREE.Vector3(x, y, z), az: Number(q.get("az") ?? 0), el: Number(q.get("el") ?? 24), d: Number(q.get("d") ?? 7), fov: 30 });
  } else wide();
  st.step(0);
  console.log(JSON.stringify(st.counters()));
}

/** window.game: `cmd(hostCmd)`, `hide()`, `go(ms, fps)` = play that long with fixed steps, then draw */
async function game(q: URLSearchParams): Promise<void> {
  await import("../../ui/tokens.css");
  await import("../../ui/fonts-host.css");
  document.documentElement.dataset.motion = q.get("motion") ?? "high";
  document.documentElement.dataset.theme = "light";
  let clock = 1_000_000 + Number(q.get("seed") ?? 0) * 7919;
  const count = Number(q.get("n") ?? 45);
  let state = picker.init({ code: "482913", now: clock, settings: { map: q.get("map") ?? "yard", seeker: q.get("seeker") ?? "bot", pace: q.get("pace") ?? "fast", catches: Number(q.get("catches") ?? 1) } } as never);
  let v!: PickerHostView;
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const { default: Host } = await import("../../host/picker/Picker");
  const { Shell } = await import("../../host/shell/Shell");
  const draw = () => {
    v = picker.hostView(state);
    flushSync(() => root.render(createElement(Shell, { menuOpen: false, onMenu: () => {}, menuLabel: "", menu: " ", strip: createElement("b", null, v.phase === "lobby" ? "" : v.code), children: createElement(Host, { v, cmd: (c: object) => ev({ e: "host", cmd: c } as never), now: () => clock, onNew: () => {} }) })));
  };
  const ev = (e: RoomEvent) => {
    const r = picker.reduce(state, e, clock);
    state = r.state;
    draw();
  };
  const join = (i: number) => ev({ e: "join", name: NAMES[i % NAMES.length]!, newId: `k${i}`, newToken: `t${i}`, avatar: codeFor(`k${i}`) } as never);
  for (let i = 0; i < count; i++) join(i);
  const w = () => (window as unknown as { __picker?: PickerWorld }).__picker;
  while (!w()) await new Promise((r) => setTimeout(r, 50));
  w()!.stage.run(false);
  w()!.stage.setLevel(Number(q.get("level") ?? 2));
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const api = {
    world: w,
    view: () => v,
    join,
    cmd: async (c: object) => (ev({ e: "host", cmd: c } as never), await tick()),
    hide: () => state.players.forEach((p, i) => ev({ e: "hide", playerId: p.id, spot: i % 9 === 8 ? null : (i * 7) % state.spots } as never)),
    /** each(probe) is called after every step */
    go: async (ms: number, fps = 60, each?: (p: ReturnType<PickerWorld["probe"]>) => void) => {
      const st = w()!.stage;
      const draw3d = st.render.bind(st);
      st.render = () => {};
      for (let t = 0; t < ms; t += 1000 / fps) {
        clock += 1000 / fps;
        if (v.phase === "seeking" && v.endsAt && clock >= v.endsAt) {
          ev({ e: "tick" } as never);
          await tick();
          await tick();
        }
        st.step(1 / fps);
        each?.(w()!.probe());
      }
      st.render = draw3d;
      st.render();
      await tick();
    },
  };
  await api.go(50);
  (window as unknown as { game: typeof api }).game = api;
}
