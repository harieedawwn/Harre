import { defineConfig, devices } from "@playwright/test";

/** `E2E_WEBKIT=1 npm run e2e` also runs the phone flow on iPhone emulation (needs `npx playwright install webkit` + `install-deps`). */
const webkit = process.env.E2E_WEBKIT === "1";
export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  workers: 1,
  reporter: [["dot"]],
  use: { baseURL: "http://127.0.0.1:8787", launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] } },
  projects: [
    { name: "chromium", testIgnore: /webkit\.spec/ },
    ...(webkit ? [{ name: "iphone-webkit", testMatch: /webkit\.spec/, use: { ...devices["iPhone 13"], launchOptions: {} } }] : []),
  ],
  webServer: {
    command: "npx wrangler dev --port 8787 --ip 127.0.0.1",
    cwd: "../..",
    url: "http://127.0.0.1:8787/",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
