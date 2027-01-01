/** The 3D part in one chunk: three, the kit of the shop and the three rooms. */
import { loadKit } from "../../three/tea/kit";
import type { Desk } from "./desk";
import { Giao } from "./giao";
import { Kho } from "./kho";
import { Pha } from "./pha";
import type { Options, World } from "./world";

export const warm = () => loadKit();
export async function room3d(box: HTMLElement, desk: Desk, o: Options): Promise<World> {
  const kit = await loadKit();
  return new { kho: Kho, pha: Pha, giao: Giao }[desk.st](box, kit, desk, o);
}
