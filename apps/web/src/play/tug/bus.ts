/** Results and the rope on their way from the socket to the match, past the page: the page is drawn anew only for a view. */
import type { ServerMsg } from "@harre/core";

export type TugMsg = Extract<ServerMsg, { t: "judged" | "rope" | "rejected" }>;
const ears = new Set<(m: TugMsg) => void>();
export const tugBus = {
  on(f: (m: TugMsg) => void) {
    ears.add(f);
    return () => void ears.delete(f);
  },
  push: (m: TugMsg) => ears.forEach((f) => f(m)),
};
