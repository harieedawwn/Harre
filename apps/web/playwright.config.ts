import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 150_000,
  workers: 1,
  reporter: [["dot"]],
  use: { baseURL: "http://127.0.0.1:8787", launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] } },
  webServer: {
    command: "npx wrangler dev --port 8787 --ip 127.0.0.1",
    cwd: "../..",
    url: "http://127.0.0.1:8787/",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
