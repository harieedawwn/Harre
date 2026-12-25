/**
 * The class photo: everybody on steps in the theatre, in twos who belong together and ones on their own, each with an act of klass.glb.
 * First the whole class, then the picture goes in on the winner in front, whose last pose ends the film.
 */
import * as THREE from "three";
import { hashOf } from "../../../three/avatars";
import { CAST, type Figure } from "../../../three/cine/figure";
import type { Part, Piece } from "../../../three/cine/player";
import type { Take } from "../../../three/cine/take";
import { hatTop } from "../overhead";
import type { Ctx } from "../scenes";

/** metres between two who belong together (the arm reaches exactly so far), between groups, from row to row, the height of a step */
const PAIR = 0.46, GAP = 0.7, DEEP = 0.62, RISE = 0.25;
/** second at which the picture goes to the winner */
const NEAR = 2.2, FOV = 27, CLOSE = 30;
/** the winner stands well before the others: close up the lens makes their head clearly the largest */
const AHEAD = 1.05;
const BAR = 0.064;
interface Row { x0: number; x1: number; y: number; z: number }

/** the groups of a row from left to right: how many, and which acts */
const GROUPS: { acts: string[]; gap: number }[] = [
  { acts: ["arm", "arm'"], gap: PAIR }, { acts: ["fold"], gap: 0 }, { acts: ["tell", "told"], gap: PAIR }, { acts: ["leap"], gap: 0 }, { acts: ["fix"], gap: 0 }, { acts: ["arm", "arm'"], gap: PAIR }, { acts: ["leap"], gap: 0 }, { acts: ["fold"], gap: 0 },
];

export function klassPiece(c: Ctx, take: Take, front: Figure | null, near: readonly Figure[], rest: readonly Figure[]): { piece: Piece; rows: Row[] } {
  // tall hats go to the back, where they hide nobody
  const parts: Part[] = [], all = [...near, ...[...rest].sort((a, b) => hatTop(a.av) - hatTop(b.av))], n = all.length;
  const put = (fig: Figure, act: string, x: number, z: number, y: number, at = 0) => {
    const mirror = act.endsWith("'");
    parts.push({ fig, take, act: mirror ? act.slice(0, -1) : act, mirror, x, z, y, h: -x * 0.045, at });
  };
  if (front) put(front, `last.${CAST[front.nature].act}`, 0, AHEAD, 0);
  // some go down in front, left and right of the winner
  const low = n < 9 ? 0 : n < 24 ? 2 : 4, up = all.slice(0, n - low), aspect = c.stage.size.w / c.stage.size.h;
  // as many rows as fill the picture best: how far away a class so wide and so high has to stand
  const far = (rows: number) => Math.max((Math.ceil(up.length / rows) * 0.62 + 0.7) / aspect, (1.45 + (rows - 1) * RISE) / (1 - 2 * BAR)), rowsN = [1, 2, 3, 4, 5].reduce((a, b) => (b <= up.length && far(b) < far(a) - 0.02 ? b : a), 1);
  all.slice(n - low).forEach((f, i) => put(f, i % 2 ? "squat'" : "squat", (i % 2 ? 1 : -1) * (0.98 + Math.floor(i / 2) * 0.72), 0.5, 0, -0.12 * i));
  const rows: Row[] = [];
  let k = 0, g = hashOf(all[0]?.av.id ?? "") % GROUPS.length;
  for (let r = 0; r < rowsN; r++) {
    const left = up.length - k, count = Math.min(left, Math.ceil(left / (rowsN - r)));
    // cut the row into groups, then set them round the middle
    const row: { f: Figure; act: string; x: number }[] = [];
    let x = 0, i = 0;
    while (i < count) {
      const wide = GROUPS[g++ % GROUPS.length]!, grp = wide.acts.length <= count - i ? wide : GROUPS[1 + (g % 2 ? 0 : 3)]!;
      grp.acts.forEach((act, j) => {
        if (j) x += grp.gap;
        row.push({ f: up[k++]!, act, x });
      });
      x += GAP;
      i += grp.acts.length;
    }
    const mid = (row[0]!.x + row.at(-1)!.x) / 2, y = r * RISE, z = -0.02 - r * DEEP;
    // the last of the first row comes too late
    if (!r && count > 2 && row.at(-1)!.act.match(/^(leap|fold|fix)$/)) row.at(-1)!.act = "tardy";
    for (const [j, p] of row.entries()) put(p.f, p.act, p.x - mid, z, y, p.act === "tardy" ? 0 : -0.35 + 0.3 * ((hashOf(`${p.f.av.id}:late`) % 100) / 100) + (j % 2) * 0.04);
    rows.push({ x0: row[0]!.x - mid - 0.5, x1: row.at(-1)!.x - mid + 0.5, y, z });
  }
  const edit = take.edits.lamps!, cam = c.stage.camera;
  const wideX = Math.max(1.1, ...parts.map((p) => Math.abs(p.x) + 0.42)), top = Math.max(...parts.map((p) => (p.y ?? 0) + 1.32)), deep = Math.min(...parts.map((p) => p.z));
  const crown = front ? Math.max(1.3, hatTop(front.av) + 0.68) : 1.4;
  const view = (t: number) => {
    const { w, h } = c.stage.size, a = w / h, close = t >= NEAR && !!front, tan = Math.tan(((close ? CLOSE : FOV) * Math.PI) / 360), free = 1 - 2 * BAR;
    // held by somebody who breathes
    const sway = 0.004, sx = sway * Math.sin(t * 1.7) + 0.002 * Math.sin(t * 3.9), sy = sway * Math.sin(t * 2.1 + 2);
    if (close) {
      const k = (t - NEAR) / (edit.secs - NEAR), low = 0.3, d = Math.max((crown + 0.06 - low) / 2 / tan / free, 0.52 / tan / a) * (1.09 - 0.07 * k * (2 - k));
      cam.position.set(0.1 + sx, 0.76 + sy, AHEAD + d);
      cam.lookAt(0, (crown + low) / 2 + 0.02, AHEAD);
    } else {
      const k = t / NEAR, mid = top / 2, d = Math.max((top + 0.12) / 2 / tan / free, wideX / tan / a) * (1.03 - 0.05 * k * (2 - k));
      cam.position.set(-0.25 + 0.2 * k + sx, mid + 0.42 + sy, 0.62 + d + Math.min(0, deep) * 0.12);
      cam.lookAt(0, mid - 0.03, 0);
    }
    cam.fov = close ? CLOSE : FOV;
    return close ? "near" : "class";
  };
  return { piece: { take, id: "lamps", edit, parts, view }, rows };
}

/** steps under the rows behind the first */
export function steps(rows: Row[], material: THREE.Material): THREE.Mesh[] {
  return rows.slice(1).map((r) => {
    const w = r.x1 - r.x0 + 0.1, m = new THREE.Mesh(new THREE.BoxGeometry(w, r.y, DEEP), material);
    m.position.set((r.x0 + r.x1) / 2, r.y / 2, r.z);
    m.receiveShadow = true;
    return m;
  });
}
