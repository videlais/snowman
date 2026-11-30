const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './test/playwright/twine',
  testMatch: '**/*.test.js',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4178',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node test/playwright/twine/server.mjs',
    url: 'http://127.0.0.1:4178/',
    reuseExistingServer: false
  },
  outputDir: 'test/playwright-results/twine'
});
