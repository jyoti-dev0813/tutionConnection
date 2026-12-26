import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: 0,
  use: {
    baseURL: "http://localhost:5180",
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "npm run dev:server",
      url: "http://localhost:4100/api/health",
      reuseExistingServer: true,
      timeout: 120000,
    },
    {
      command: "npm run dev:client",
      url: "http://localhost:5180",
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
