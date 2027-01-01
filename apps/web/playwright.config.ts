import { defineConfig, devices } from "@playwright/test";

/** `E2E_WEBKIT=1 npm run e2e` also runs the phone flow on iPhone emulation (needs `npx playwright install webkit` + `install-deps`). */
/** `BASE_URL=http://127.0.0.1:8797 npm run e2e`: a port of its own, when another clone of the repo has a server on 8787 */
const base = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const webkit = process.env.E2E_WEBKIT === "1";
/** 3D or measured times: one at a time, and a test that fails beside others moves here. The night run starts this project after the other one */
const ALONE = /(cine|cpu|film|hall|lab|lookbook|m1|m1\.memory|memory3d|moments|picker|race|roster|seams|station|tea|tug|wardrobe|weak)\.spec/;
export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  workers: 3,
  reporter: [["dot"]],
  use: { baseURL: base, launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] } },
  projects: [
    { name: "chromium", testIgnore: [/webkit\.spec/, ALONE] },
    { name: "alone", testMatch: ALONE, workers: 1 },
    ...(webkit ? [{ name: "iphone-webkit", testMatch: /webkit\.spec/, use: { ...devices["iPhone 13"], launchOptions: {} } }] : []),
  ],
  webServer: {
    command: `npx wrangler dev --port ${new URL(base).port} --ip 127.0.0.1 --var E2E:1`,
    cwd: "../..",
    url: `${base}/`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
