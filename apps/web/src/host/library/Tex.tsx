/** Text with formulas for long lists: rendered once per text and at once after the first time, so scrolling doesn't flicker. */
import { useEffect, useState } from "react";

let math: { renderRich: (s: string) => string } | null = null;
const done = new Map<string, string>();

const inline = (text: string) => text.replace(/\$\$/g, "$").replace(/\s*\n\s*/g, " ");
function html(src: string): string {
  let h = done.get(src);
  if (h === undefined) done.set(src, (h = math!.renderRich(src)));
  return h;
}
/** Draws the formulas of the list while the computer is idle, so that a search only has to show them. Returns the stop. */
export function warmTex(texts: string[]): () => void {
  const todo = texts.filter((x) => x.includes("$")).map(inline);
  const idle = window.requestIdleCallback ?? ((f: (d: { timeRemaining: () => number }) => void) => window.setTimeout(() => f({ timeRemaining: () => 0 }), 30));
  let on = todo.length > 0;
  const step = (d: { timeRemaining: () => number }) => {
    if (!on) return;
    do { const x = todo.pop(); if (x === undefined) return; html(x); } while (d.timeRemaining() > 6);
    idle(step);
  };
  if (on) void import("../../net/math").then((m) => { math = m; idle(step); });
  return () => { on = false; };
}

export function Tex({ text, line = false }: { text: string; /** one flowing line: display formulas become inline */ line?: boolean }) {
  const [, again] = useState(0);
  const src = line ? inline(text) : text;
  const has = src.includes("$");
  useEffect(() => {
    if (!has || math) return;
    let live = true;
    void import("../../net/math").then((m) => { math = m; if (live) again(1); });
    return () => { live = false; };
  }, [has]);
  if (!has || !math) return <span style={{ whiteSpace: line ? undefined : "pre-line" }}>{src}</span>;
  return <span dangerouslySetInnerHTML={{ __html: html(src) }} />;
}
