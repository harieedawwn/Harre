/** Look at the boost alone: /src/three/dev/boost.html?x=2 (&player for the phone version, &open for the light during the question). Click to replay. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { BoostX } from "@harre/core";
import "../../ui/tokens.css";
import { Boost } from "../../host/boost/Boost";
import { Aura, PlayBoost } from "../../ui/BoostParts";

const q = new URLSearchParams(location.search), x = Number(q.get("x") ?? 2) as BoostX;
document.documentElement.style.setProperty("--font-display", "Archivo");
function Demo() {
  const [n, setN] = useState(0);
  return (
    <div onClick={() => setN(n + 1)} style={{ position: "relative", height: "100dvh", overflow: "hidden", containerType: "size", color: "#fff", background: "linear-gradient(oklch(.17 .05 258),oklch(.17 .05 258)),url(/ground/silk.webp) center/cover,oklch(.45 .105 258)", backgroundBlendMode: "screen,multiply,normal" }}>
      {["Thuỳ Dư", "Bảo Long", "Gia Huy", "Đức Anh"].map((w, i) => <p key={w} style={{ margin: "2.4cqh 4cqw", padding: "4cqh 3cqw", background: i ? "oklch(.45 .105 258)" : "#fff", color: i ? "#fff" : "#111", font: "700 4cqh Archivo" }}>{w}</p>)}
      {!q.has("open") && (q.has("player") ? <PlayBoost key={n} x={x} at={0} /> : <Boost key={n} x={x} at={0} />)}
      <div key={`a${n}`} style={q.has("open") ? undefined : ({ "--at": "0s" } as React.CSSProperties)}><Aura x={x} /></div>
    </div>
  );
}
createRoot(document.getElementById("r")!).render(<Demo />);
