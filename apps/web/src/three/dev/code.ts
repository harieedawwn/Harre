import { randomAvatar } from "@harre/core";
import { hashOf } from "../avatars";
/** the same random avatar for the same id, so pictures can be compared */
export function codeFor(id: string): string {
  let k = 0;
  return randomAvatar(() => hashOf(`${id}/${k++}`) / 4294967296);
}
