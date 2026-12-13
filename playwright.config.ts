import { defineConfig, devices } from '@playwright/test';

// Проверяем продакшен-сборку (там работает service worker), телефон 390×844.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    // Знакомство при первом запуске пройдено: остальные проверки начинают сразу с экранов (его проверяет welcome.spec.ts)
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'academy.onboarded', value: '1' }] }],
    },
  },
  projects: [
    { name: 'chromium-phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    // WebKit (движок Safari): задачи, реванш и IndexedDB — план M3 требует проверки в WebKit
    {
      name: 'webkit-phone',
      // M5: урок — липкий ряд кнопок и отступы под «чёлку» в Safari ведут себя иначе
      testMatch: /(puzzles|lesson|exam|today|welcome|m6|progress|settings|licenses|library)\.spec\.ts/,
      use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
