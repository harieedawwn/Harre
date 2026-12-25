/** The way of the race in 3D: school yard, a street of trees, the ground with its stands. Only what is near the camera is drawn, as instances. */
import * as THREE from "three";
import { CHALK, CLAY, GRASS, Paint, SAND, type PropName, type Props } from "../live/field";

/** metres between two lanes */
export const LANE = 1;
/** seen before and behind the middle of the picture */
const BACK = 45, FRONT = 75, STEP = 8;
const INK = 0x3a3266, ROAD = 0x8f93a6, PAVE = 0xe6d3b4, SHADE = 0x7fae5c, STAND = [0xe9dcc6, 0xdccbb0] as const, SEAT = [0x4f8fd8, 0xf7b93e, 0xe25a4c, 0x5bb36a] as const;

interface Spot { x: number; z: number; h: number; s: number }
export class World {
  readonly group = new THREE.Group();
  private kinds: { mesh: THREE.InstancedMesh; spots: Spot[] }[] = [];
  private at = Infinity;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  /** half the width of the lanes */
  readonly half: number;

  constructor(props: Props, lanes: number, readonly track: number, colour: number) {
    const h = (this.half = (lanes * LANE) / 2), L = track, a = 0.3 * L, b = 0.72 * L, back = -h - 2.4;
    const spots = new Map<PropName, Spot[]>();
    const put = (n: PropName, x: number, z: number, turn = 0, s = 1) => { const l = spots.get(n) ?? []; spots.set(n, l); l.push({ x, z, h: turn, s }); };
    const p = new Paint();
    // the ground of the three stretches, then the lanes over all of it
    p.rect(-160, a, -90, 90, 0, SAND).rect(a, b, -90, 90, 0, GRASS).rect(b, L + 200, -90, 90, 0, GRASS);
    p.rect(a, b, back - 7.5, back - 3.6, 1, ROAD).rect(a, b, back - 3.6, back + 0.9, 1, PAVE).rect(-40, L + 40, h, h + 2.2, 1, PAVE);
    p.rect(-40, L + 40, -h - 0.25, h + 0.25, 2, CLAY);
    for (let i = 0; i <= lanes; i++) p.rect(-40, L + 40, -h + i * LANE - 0.025, -h + i * LANE + 0.025, 3, CHALK);
    p.rect(-0.06, 0.06, -h, h, 4, CHALK);
    const every = L < 150 ? 25 : 50;
    for (let x = 12.5; x < L - 3; x += 12.5) p.rect(x - 0.03, x + 0.03, -h, h, 4, x % every ? 0xe79a82 : CHALK);
    // chequered line and a gate that everybody runs through
    const n = Math.round((h * 2) / 0.25), d = (h * 2) / n;
    for (let i = 0; i < n; i++) for (const k of [0, 1, 2]) p.rect(L - 0.25 + k * 0.25, L + k * 0.25, -h + i * d, -h + (i + 1) * d, 4, (i + k) % 2 ? INK : CHALK);
    for (const z of [-h - 0.45, h + 0.45]) p.post(L, z, 0.09, 3.2, colour).box(L, 3.2, z, 0.3, 0.14, 0.3, CHALK);
    for (let i = 0; i < n + 2; i++) for (const k of [0, 1]) p.box(L, 2.66 + k * 0.22, -h - d + (i + 0.5) * d, 0.08, 0.22, d, (i + k) % 2 ? INK : CHALK);
    // boards with the metres; the numbers are drawn on them below
    const boards: number[] = [];
    for (let x = every; x < L - 8; x += every) boards.push(x), p.post(x - 0.55, -h - 0.62, 0.035, 0.75, INK).post(x + 0.55, -h - 0.62, 0.035, 0.75, INK).box(x, 0.68, -h - 0.62, 1.5, 0.62, 0.06, colour);
    // the yard
    put("school_front", 7, back - 8);
    put("flag_pole", -4, back - 3);
    const YARD: [PropName, number, number][] = [["swing", 3.4, 0], ["planter_box", 1, 0], ["slide", 3.4, Math.PI / 2], ["bike_rack", 1.4, 0], ["parasol_table", 2.6, 0], ["sandbox", 2.6, 0]];
    let i = 0;
    for (let x = 18; x < a - 2; x += 5.5, i++) { const [k, z, t] = YARD[i % YARD.length]!; put(k, x, back - z, t); if (i % 2) put("tree_round", x + 2, back - 6.5, i); }
    for (let x = -30; x < a; x += 9) put("tree_tall", x, back - 15 - (x % 2), x);
    // the street
    i = 0;
    for (let x = a + 2; x < b - 2; x += 6, i++) {
      put(i % 2 ? "tree_tall" : "tree_round", x, back - 1.7, i * 1.7, i % 2 ? 0.95 : 1.1);
      p.rect(x - 1.4, x + 1.4, back - 2.7, back - 0.8, 2, 0xcdbb98);
      if (i % 5 === 2) put("food_cart", x + 3, back - 0.9, 0.3);
      else if (i % 5 === 4) put("water_tank", x + 3, back - 1.2);
      else put("bush_big", x + 3, back - 1.5, 0, 0.8);
      put("tree_round", x + 2, back - 10.5 - (i % 3), i, 1.15);
      p.rect(x, x + 2, back - 5.6, back - 5.45, 2, CHALK);
    }
    // the ground with the stands
    for (let x = b + 1; x < L + 16; x += 8) {
      for (const k of [0, 1, 2, 3]) {
        p.box(x + 3.9, 0, back - 1.6 - k * 0.8, 7.8, 0.38 + k * 0.42, 0.8, STAND[k % 2]!);
        for (let j = 0; j < 10; j++) p.box(x + 0.45 + j * 0.77, 0.38 + k * 0.42, back - 1.75 - k * 0.8, 0.5, 0.12, 0.34, SEAT[Math.floor((x - b) / 8) % 4]!);
      }
      put("banner", x + 3.9, back - 6.1, 0, 1);
      put("tree_tall", x, back - 9, x);
    }
    // on the near side nothing that could stand before anybody: beds, and trees far away
    for (let x = -20; x < L + 30; x += 14) put("planter_box", x, h + 3.2), put("tree_round", x + 5, h + 46 + ((x * 7) % 5), x, 1.5);
    for (const l of spots.values()) for (const q of l) if (q.z < 0 && q.s > 0.7) p.rect(q.x - 0.9, q.x + 0.9, q.z - 0.5, q.z + 0.6, 1.5, q.x < a ? 0xe6c896 : SHADE);
    const ground = p.mesh();
    ground.castShadow = ground.receiveShadow = false;
    ground.frustumCulled = false;
    this.group.add(ground);
    for (const [k, l] of spots) {
      l.sort((x, y) => x.x - y.x);
      const most = Math.max(...l.map((x) => l.filter((y) => y.x >= x.x && y.x <= x.x + BACK + FRONT + STEP).length));
      const mesh = new THREE.InstancedMesh(props.piece(k), props.material(), most);
      mesh.frustumCulled = false;
      this.kinds.push({ mesh, spots: l });
      this.group.add(mesh);
    }
    if (boards.length) this.group.add(this.numbers(boards, -h - 0.58, colour));
    this.look(0);
  }

  /** "50 m" on every board: one picture for all of them */
  private numbers(list: readonly number[], z: number, colour: number): THREE.Mesh {
    const c = document.createElement("canvas"), H = 96, W = 256;
    c.width = W;
    c.height = H * list.length;
    const g = c.getContext("2d")!;
    g.fillStyle = `#${colour.toString(16).padStart(6, "0")}`;
    g.fillRect(0, 0, W, c.height);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "800 66px 'Archivo Wide', Archivo, sans-serif";
    const pos: number[] = [], uv: number[] = [], n = list.length;
    list.forEach((x, i) => {
      g.fillText(`${x} m`, W / 2, (i + 0.54) * H);
      const [l, r, b, t, u, v] = [x - 0.72, x + 0.72, 0.72, 1.26, 1 - i / n, 1 - (i + 1) / n];
      pos.push(l, b, z, r, b, z, r, t, z, l, b, z, r, t, z, l, t, z);
      uv.push(0, v, 1, v, 1, u, 0, v, 1, u, 0, u);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map }));
    m.frustumCulled = false;
    this.board = m.material as THREE.MeshBasicMaterial;
    return m;
  }
  private board: THREE.MeshBasicMaterial | null = null;
  /** boards have no light of their own: they go dark with the day */
  day(k: number) { this.board?.color.setScalar(0.08 + 0.92 * k); }

  /** the camera looks at x: what is near it is put into the picture */
  look(x: number) {
    if (Math.abs(x - this.at) < STEP) return;
    this.at = x;
    for (const { mesh, spots } of this.kinds) {
      let n = 0;
      for (const q of spots) if (q.x > x - BACK && q.x < x + FRONT) mesh.setMatrixAt(n++, this.m.compose(this.p.set(q.x, 0, q.z), this.q.setFromAxisAngle(UP, q.h), this.s.setScalar(q.s)));
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() { this.board?.map?.dispose(); }
}
const UP = new THREE.Vector3(0, 1, 0);
