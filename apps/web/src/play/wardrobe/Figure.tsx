/** You, in the wardrobe: a picture at once, and a figure to turn round where the machine is good for it. */
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../../ui/Avatar";
import type { Room } from "./dressing";
import s from "./wardrobe.module.css";

/** tries that never came to an end (the page died), or "no" for good */
const KEY = "harre.turn";
const memo = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } } };
const test = new URLSearchParams(location.search).has("gl");

/** WebGL2 on a real graphics card, no data saver, motion wanted, and no bad memories */
function may3D(): boolean {
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (net?.saveData || /2g/.test(net?.effectiveType ?? "") || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const was = memo.get();
  if (was === "no" || Number(was) >= 2) return false;
  try {
    const g = document.createElement("canvas").getContext("webgl2", test ? {} : { failIfMajorPerformanceCaveat: true });
    const info = g?.getExtension("WEBGL_debug_renderer_info");
    const slow = !test && info && /swiftshader|llvmpipe|softpipe|basic render/i.test(String(g!.getParameter(info.UNMASKED_RENDERER_WEBGL)));
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!g && !slow;
  } catch {
    return false;
  }
}

export function Figure({ code }: { code: string }) {
  const box = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  const now = useRef(code);
  now.current = code;
  const [on, setOn] = useState(false);
  useEffect(() => {
    let dead = false;
    const fail = () => { memo.set("no"); room.current?.dispose(); room.current = null; if (!dead) setOn(false); };
    const go = () => {
      if (dead || !may3D()) return;
      memo.set(String((Number(memo.get()) || 0) + 1));
      void import("./dressing").then((m) => (dead ? null : m.enter(box.current!, now.current, { lost: fail, test }))).then(async (r) => {
        memo.set("0");
        if (dead || !r) return r?.dispose();
        room.current = r;
        const ok = await r.wear(now.current);
        if (!dead) setOn(ok);
      }).catch((e: unknown) => {
        // no network is not the machine's fault
        if (navigator.onLine && !/fetch|avatar files|^no |import/i.test(String((e as Error)?.message))) fail(); else memo.set("0");
      });
    };
    // first the lobby: pictures there, everything can be pressed
    const wait = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 4000 }) : go()), 1200);
    return () => { dead = true; clearTimeout(wait); room.current?.dispose(); room.current = null; };
  }, []);
  useEffect(() => { void room.current?.wear(code).then((ok) => { if (room.current && now.current === code) setOn(ok); }); }, [code]);
  return (
    <div ref={box} className={s.turn} data-on={on || undefined} data-code={code}>
      {!on && <Avatar code={code} className={s.me} />}
    </div>
  );
}
