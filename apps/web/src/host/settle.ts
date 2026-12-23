import { useEffect, useState } from "react";
import { level } from "./motion";

/** Shows `from` first, then `to`: a CSS transition on the element does the moving. Low and off motion start at `to`. */
export function useSettle<T>(from: T, to: T, key: unknown): T {
  const [done, setDone] = useState<unknown>(null);
  const still = level() === "low" || level() === "off";
  useEffect(() => {
    const id = setTimeout(() => setDone(key), 350);
    return () => clearTimeout(id);
  }, [key]);
  return still || done === key ? to : from;
}
