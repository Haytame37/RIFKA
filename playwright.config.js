import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against a production build that talks to the Firebase
// emulators (never to the real project).
//   npm run test:e2e:ui   UI, accessibility and offline tests (no backend needed)
//   npm run test:e2e      everything, including two-user real-time tests (@emulator),
//                         inside `firebase emulators:exec` (needs Java)
const PORT = 4300;

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command:
      `vite build --outDir dist-e2e --emptyOutDir && vite preview --outDir dist-e2e --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_USE_EMULATORS: "true",
      VITE_FIREBASE_PROJECT_ID: "demo-rifka",
      VITE_FIREBASE_API_KEY: "demo-key",
      VITE_FIREBASE_AUTH_DOMAIN: "demo-rifka.firebaseapp.com",
      VITE_FIREBASE_APP_ID: "1:000000000000:web:0000000000000000000000",
    },
  },
});
