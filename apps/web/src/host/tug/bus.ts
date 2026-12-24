/** The rope on its way from the socket to the projector's match: up to five times a second, past the page. */
export interface RopeMsg { pos: number; right: [number, number] }
const ears = new Set<(m: RopeMsg) => void>();
export const ropeBus = {
  on(f: (m: RopeMsg) => void) {
    ears.add(f);
    return () => void ears.delete(f);
  },
  push: (m: RopeMsg) => ears.forEach((f) => f(m)),
};
