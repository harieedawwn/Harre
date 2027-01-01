/** Dev page of the stations (vite only), and what the test plays on: ?st=kho|pha|giao &clear &flat &len=ms &still (starts paused) &nohelp &a=avatar &auto (a hand plays by itself and knows every answer) &drink=tea,top,cover */
import "../../ui/tokens.css";
import "../../ui/fonts.css";
import { createRoot } from "react-dom/client";
import type { TeaStation } from "@harre/core/modes/tea/rules.js";
import type { Desk } from "./desk";
import { Ghost, worker } from "./ghost";
import Drink from "./Drink";
import { fakeRoom } from "./fake";
import Station from "./Station";
import type { World } from "./world";

const q = new URLSearchParams(location.search), color = q.get("color") ?? "wine";
document.documentElement.dataset.color = color;
const css = getComputedStyle(document.documentElement);
const room = fakeRoom({ station: (q.get("st") ?? "kho") as TeaStation, clear: q.has("clear"), h: Number(css.getPropertyValue("--h")), c: Number(css.getPropertyValue("--c")), helpers: !q.has("nohelp"), ...(q.has("len") ? { len: Number(q.get("len")) } : {}), ...(q.has("a") ? { avatar: q.get("a")! } : {}) });
const box: { room: typeof room; desk: Desk | null; world: World | null; ready: boolean } = { room, desk: null, world: null, ready: false };
Object.assign(window, { tea: box });
if (q.has("taught")) localStorage.setItem("harre.tea.seen", JSON.stringify(["plug", "pump", "tap", "bowl", "bottle", "lever", "cup", "button", "bag"]));
setInterval(() => room.tick(), 100);
let ghost: Ghost | null = null, before = performance.now();
const plays = () => { const now = performance.now(), d = box.desk; if (d && box.ready) { ghost ??= new Ghost(d, box.world, worker); ghost.tick((now - before) / 1000); if (d.gate && !d.gate.picked && now - d.gate.at > 900) d.answer(room.right()); } before = now; requestAnimationFrame(plays); };
if (q.has("auto")) plays();
const drink = q.get("drink")?.split(",").map(Number);
if (drink) createRoot(document.getElementById("root")!).render(<Drink drink={{ tea: drink[0]!, top: drink[1]!, cov: drink[2]! }} onDone={() => { document.title = "drunk"; }} />);
else createRoot(document.getElementById("root")!).render(<Station room={room} flat={q.has("flat")} {...(q.has("real") ? {} : { test: Number(q.get("dpr") ?? 1) })} onDesk={(d) => { box.desk = d; if (q.has("flat")) { box.ready = true; if (!q.has("still")) room.start(); } }} onWorld={(w) => { box.world = w; box.ready = true; if (!q.has("still")) room.start(); }} />);
