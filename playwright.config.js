import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  reporter: 'line',
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'msedge', locale: 'ko-KR', timezoneId: 'Asia/Seoul' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: { command: `python -m http.server ${PORT} --bind 127.0.0.1`, port: PORT, reuseExistingServer: false, stdout: 'ignore', stderr: 'ignore' },
})
