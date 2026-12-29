import { defineConfig, devices } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174) // 묶음을 나눠 함께 돌릴 때 바꾼다.

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/warm-up.js',
  fullyParallel: true,
  workers: 3,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  reporter: 'line',
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'msedge', locale: 'ko-KR', timezoneId: 'Asia/Seoul' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: { command: 'node tests/serve.js', env: { PORT: String(PORT) }, port: PORT, reuseExistingServer: false, stdout: 'ignore', stderr: 'ignore' },
})
