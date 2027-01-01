/** The 3D part in one chunk: three, the kit of the shop and the three rooms. */
import { loadKit } from "../../three/tea/kit";
import type { Desk } from "./desk";
import { Giao } from "./giao";
import { Kho } from "./kho";
import { Pha } from "./pha";
import type { Options, World } from "./world";

/** @param guests Giao also needs people */
export const warm = (guests: boolean) => Promise.all([loadKit(), ...(guests ? ["wear/base", "wear/clips", "avatar/moves"].map((n) => fetch(`/3d/${n}.glb`).then((r) => r.arrayBuffer())) : [])]);
export async function room3d(box: HTMLElement, desk: Desk, o: Options): Promise<World> {
  const kit = await loadKit();
  return new { kho: Kho, pha: Pha, giao: Giao }[desk.st](box, kit, desk, o);
}
