import { lazy, useState, type ComponentType } from "react";

/**
 * A lazy chunk that can be fetched ahead. React.lazy alone suspends once more on first use even when the code is
 * already here, and that shows an empty stage for up to 300 ms; this renders at once when `load()` has finished.
 */
export function chunk<M extends object>(get: () => Promise<M>) {
  let now: M | undefined;
  const load = () => get().then((m) => (now = m));
  const pick = <P extends object>(from: (m: M) => ComponentType<P>): ComponentType<P> => {
    const Later = lazy(() => load().then((m) => ({ default: from(m) }))) as unknown as ComponentType<P>;
    return function Chunk(p: P) {
      const [C] = useState<ComponentType<P>>(() => (now ? from(now) : Later));
      return <C {...p} />;
    };
  };
  return { load, pick };
}
