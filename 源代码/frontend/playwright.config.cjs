const { defineConfig } = require('@playwright/test')
module.exports = defineConfig({
  testDir: './tests',
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://127.0.0.1:8080',
    channel: process.env.TEST_BROWSER || 'msedge',
    viewport: { width: 390, height: 844 },
  },
})
