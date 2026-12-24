/** Reads a CMU BVH take (3ds Max flavour: frame 0 is the T-pose) into world rotations and positions, 30 a second, metres. */
import { readFileSync } from "node:fs";

const UNIT = 0.0564; // the files' unit in metres
export function readBvh(T, file, fps = 30) {
  const txt = readFileSync(file, "utf8");
  const cut = txt.indexOf("MOTION");
  const tok = txt.slice(0, cut).split(/\s+/);
  const joints = [];
  const stack = [];
  let end = false;
  for (let i = 0; i < tok.length; i++) {
    if (tok[i] === "ROOT" || tok[i] === "JOINT") {
      const j = { name: tok[++i], parent: stack.at(-1) ?? -1, ch: [], tip: null };
      joints.push(j);
      stack.push(joints.length - 1);
    } else if (tok[i] === "End") (end = true), stack.push(stack.at(-1));
    else if (tok[i] === "}") (end = false), stack.pop();
    else if (tok[i] === "OFFSET") {
      const v = new T.Vector3(+tok[i + 1], +tok[i + 2], +tok[i + 3]).multiplyScalar(UNIT);
      if (end) joints[stack.at(-1)].tip = v;
      else joints[stack.at(-1)].off = v;
      i += 3;
    } else if (tok[i] === "CHANNELS") {
      const n = +tok[++i];
      joints[stack.at(-1)].ch = tok.slice(i + 1, i + 1 + n);
      i += n;
    }
  }
  const lines = txt.slice(cut).trim().split(/\r?\n/);
  const dt = +lines[2].split(":")[1];
  const rows = lines.slice(3);
  const step = Math.round(1 / fps / dt);
  const AX = { Xrotation: new T.Vector3(1, 0, 0), Yrotation: new T.Vector3(0, 1, 0), Zrotation: new T.Vector3(0, 0, 1) };
  const at = (line) => {
    const v = line.trim().split(/\s+/).map(Number);
    const q = {}, p = {};
    let k = 0;
    joints.forEach((j) => {
      const l = new T.Quaternion(), o = j.off.clone();
      for (const c of j.ch) {
        const x = v[k++];
        if (c === "Xposition") o.x += x * UNIT;
        else if (c === "Yposition") o.y += x * UNIT;
        else if (c === "Zposition") o.z += x * UNIT;
        else l.multiply(new T.Quaternion().setFromAxisAngle(AX[c], (x * Math.PI) / 180));
      }
      const up = joints[j.parent];
      q[j.name] = up ? q[up.name].clone().multiply(l) : l;
      p[j.name] = up ? o.applyQuaternion(q[up.name]).add(p[up.name]) : o;
      if (j.tip) p[`${j.name}_tip`] = j.tip.clone().applyQuaternion(q[j.name]).add(p[j.name]);
    });
    return { q, p };
  };
  const frames = [];
  for (let i = 1; i < rows.length; i += step) frames.push(at(rows[i]));
  return { rest: at(rows[0]), frames, joints: joints.map((j) => [j.name, joints[j.parent]?.name]) };
}
