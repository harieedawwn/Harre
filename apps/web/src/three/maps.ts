/** A map GLB in the scene: the set, one rocking mesh per hiding spot, sign textures, and the camera hints baked by tools/3d. */
import * as THREE from "three";
import { heightAt, PICKER_MAPS, type MapId, type PickerMap } from "./walk";
import { loadIfPresent } from "./avatars";
import { mapMaterial } from "./look";

export interface SpotShot {
  id: string;
  az: number;
  el: number;
}
export class MapScene {
  readonly group = new THREE.Group();
  readonly data: PickerMap;
  readonly spots: THREE.Object3D[][] = [];
  readonly shots: SpotShot[];
  private rock: ({ t: number; a: number; dir: number } | null)[] = [];

  private constructor(id: MapId, scene: THREE.Object3D, signs: THREE.Texture) {
    this.data = PICKER_MAPS[id];
    this.shots = (scene.userData.shots as SpotShot[] | undefined) ?? [];
    const set = mapMaterial();
    const sm = new THREE.MeshToonMaterial({ map: signs });
    const meshes: THREE.Mesh[] = [];
    scene.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) meshes.push(n as THREE.Mesh);
    });
    scene.updateMatrixWorld(true);
    for (const m of meshes) {
      const sign = m.name.includes("signs");
      m.geometry.setAttribute("tint", m.geometry.getAttribute("color"));
      m.geometry.deleteAttribute("color");
      m.material = sign ? sm : set;
      m.castShadow = !sign && !m.name.includes("air_");
      m.receiveShadow = true;
    }
    // each spot becomes a pivot on the floor; its meshes keep their quantised transforms inside
    this.data.spots.forEach((s, i) => {
      const p = new THREE.Group();
      p.position.set(s.x, heightAt(this.data, s.x, s.z), s.z);
      this.group.add(p);
      p.updateMatrixWorld(true);
      for (const m of meshes) if (m.name.startsWith(`spot_${s.id}`)) p.attach(m);
      this.spots[i] = [p];
      this.rock[i] = null;
    });
    this.group.add(scene);
  }

  static async load(id: MapId, base = "/3d"): Promise<MapScene> {
    const [g, tex] = await Promise.all([loadIfPresent(`${base}/map/${id}.glb`), new THREE.TextureLoader().loadAsync(`${base}/map/signs.webp`)]);
    if (!g) throw new Error(`map ${id} missing`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = 8;
    return new MapScene(id, g.scene, tex);
  }

  y = (x: number, z: number) => heightAt(this.data, x, z);

  /** rattle a hiding spot: a = strength, about 0.4 for a rustle and 1 for a catch */
  shake(i: number, a = 0.5) {
    this.rock[i] = { t: 0, a, dir: i % 2 ? 1 : -1 };
  }
  update(dt: number) {
    this.rock.forEach((r, i) => {
      if (!r) return;
      r.t += dt;
      const p = this.spots[i]![0]!;
      const k = Math.exp(-r.t * 5) * r.a;
      p.rotation.z = Math.sin(r.t * 34) * 0.055 * k * r.dir;
      p.rotation.x = Math.sin(r.t * 27 + 1) * 0.03 * k;
      const q = 1 + Math.sin(r.t * 30) * 0.035 * k;
      p.scale.set(1 / q, q, 1 / q);
      if (r.t > 1.1) {
        p.rotation.set(0, 0, 0);
        p.scale.setScalar(1);
        this.rock[i] = null;
      }
    });
  }
}
