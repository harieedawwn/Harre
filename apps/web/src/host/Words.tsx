import { Rich } from "../ui/Rich";

/** A dash never starts a line: "1418 – 1427" breaks after it. */
export const nb = (x: string) => x.replace(/ ([–—-]) /g, "\u00a0$1 ");

/** Prompt split into words (each rises into place in the intro); formulas stay whole. Newlines are kept. */
export function Words({ text }: { text: string }) {
  const parts = nb(text).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  const out: React.ReactNode[] = [];
  parts.forEach((p, i) => {
    if (i % 2 === 1) {
      // display math takes its own line and must not be cropped by the word mask
      const block = p.startsWith("$$") ? { display: "block", overflow: "visible" } : undefined;
      out.push(<span key={i} className="w" style={block}><span className="wi" data-wi><Rich text={p} /></span></span>);
      return;
    }
    p.split(/([ \t\n]+)/).forEach((w, j) => {
      if (!w) return;
      if (/^\s+$/.test(w)) out.push(w.includes("\n") ? <br key={`${i}.${j}`} /> : " ");
      else out.push(<span key={`${i}.${j}`} className="w"><span className="wi" data-wi>{w}</span></span>);
    });
  });
  return <>{out}</>;
}
