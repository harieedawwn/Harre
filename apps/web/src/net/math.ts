import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Escape text, render $...$ / $$...$$ with KaTeX (trust: false). Newlines become <br>. */
export function renderRich(src: string): string {
  const parts = src.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return esc(p).replace(/\n/g, "<br>");
      const display = p.startsWith("$$");
      const tex = p.slice(display ? 2 : 1, display ? -2 : -1);
      return katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false });
    })
    .join("");
}
