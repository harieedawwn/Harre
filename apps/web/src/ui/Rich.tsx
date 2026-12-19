import { useEffect, useState } from "react";

/** Text that may contain math; KaTeX chunk is loaded only when a `$` appears. */
export function Rich({ text, className }: { text: string; className?: string }) {
  const hasMath = text.includes("$");
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    if (!hasMath) return;
    let live = true;
    void import("../net/math").then((m) => live && setHtml(m.renderRich(text)));
    return () => {
      live = false;
    };
  }, [text, hasMath]);
  if (hasMath && html !== null) return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  return (
    <span className={className} style={{ whiteSpace: "pre-line" }}>
      {text}
    </span>
  );
}
