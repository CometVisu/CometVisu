/**
 * Playwright config for design layout regression tests.
 *
 * Start a built CometVisu instance and point CV_BASE_URL at it, e.g.
 *   CV_BASE_URL=http://localhost:8085 npx playwright test --config=source/test/playwright/playwright.design.config.js
 */
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: 'design-layout.playwright.js',
  timeout: 60000,
  expect: {
    timeout: 5000
  },
  use: {
    baseURL: process.env.CV_BASE_URL || 'http://localhost:8000',
    headless: true,
    viewport: { width: 1024, height: 900 },
    locale: 'de',
    ignoreHTTPSErrors: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  reporter: 'line',
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: {
          args: ['--disable-gpu', '--no-sandbox', '--disable-setuid-sandbox']
        }
      }
    }
  ]
});
