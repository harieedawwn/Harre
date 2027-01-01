/** Opens the 3D dev page (vite) in Chromium for the shot, flicker and movement tools. */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";

const { chromium } = createRequire(join(ROOT, "apps/web/package.json"))("@playwright/test");
/** VITE_PORT: a port of its own, when another clone of the repo has one on 5199 */
const PORT = Number(process.env.VITE_PORT ?? 5199);
const URL3D = `http://127.0.0.1:${PORT}/src/three/dev/index.html`;
/** Vite allows one dev server per folder: tools running side by side share it, and the last one to end stops it. */
const USERS = join(tmpdir(), `harre-3d-vite${process.env.VITE_PORT ?? ""}`);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
let server;
export const serve = () => (server ??= (async () => {
  mkdirSync(USERS, { recursive: true });
  writeFileSync(join(USERS, String(process.pid)), "");
  process.once("exit", () => {
    rmSync(join(USERS, String(process.pid)), { force: true });
    if (readdirSync(USERS).some((f) => f !== "vite" && alive(Number(f)))) return;
    try { process.kill(-Number(readFileSync(join(USERS, "vite"), "utf8"))); } catch {}
    rmSync(join(USERS, "vite"), { force: true });
  });
  for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, () => process.exit(1));
  const up = () => fetch(URL3D).then((r) => r.ok, () => false);
  if (!(await up())) {
    // two tools started at once both try; the lock lets one server through and only that one is written down
    const vite = spawn("npx", ["vite", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: join(ROOT, "apps/web"), stdio: "ignore", detached: true });
    let ended = false;
    vite.once("exit", () => (ended = true));
    vite.unref();
    for (let i = 0; i < 80 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
    await new Promise((r) => setTimeout(r, 1200));
    if (!ended) writeFileSync(join(USERS, "vite"), String(vite.pid));
    if (!(await up())) throw new Error("vite did not start");
  }
  return URL3D;
})());
/** the browser with WebGL on the processor */
export const browse = () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
export async function open({ width = 1280, height = 720, log = true, scale = 1 } = {}) {
  const url = await serve();
  const browser = await browse();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("favicon")) console.log("  http", r.status(), r.url()); });
  if (log) {
    page.on("console", (m) => { if (!/GPU stall|\[vite\]|GL Driver/.test(m.text())) console.log("  page:", m.text().slice(0, 400)); });
    page.on("pageerror", (e) => console.log("  pageerror:", String(e.stack ?? e).slice(0, 600)));
  }
  return {
    page,
    go: async (query) => {
      await page.goto(`${url}?${query}`);
      const broken = new Promise((_, no) => page.once("pageerror", (e) => no(e)));
      await Promise.race([broken, page.waitForFunction(() => window.ready === true, null, { timeout: 45_000 })]);
    },
    close: () => browser.close(),
  };
}
