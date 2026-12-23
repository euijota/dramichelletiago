import { defineConfig } from "@playwright/test";

// Testes do painel real com API local simulada. Nenhum dado de produção é acessado.
export default defineConfig({
  testDir: "tests/today",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: { baseURL: "http://127.0.0.1:5183", channel: "chrome", screenshot: "only-on-failure" },
  reporter: "list",
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5183 --strictPort",
    url: "http://127.0.0.1:5183/auth",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_ui_test",
      SUPABASE_URL: "http://127.0.0.1:54321",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_ui_test",
    },
  },
});
