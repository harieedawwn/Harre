import type { ReactNode } from "react";
import s from "./tool.module.css";

/** Setup form of a class tool. Its submit button is the bar's primary (`form="tool-form"`). */
export function ToolSheet({ title, children }: { title: string; children: ReactNode }) {
  return <main className={s.sheet}><div className={s.box}><h1>{title}</h1>{children}</div></main>;
}
