import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests', workers: 1, timeout: 60000,
  use: { baseURL: process.env.MISTRIDESK_TEST_URL || 'http://127.0.0.1:5173', channel: 'chrome', headless: true,
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
    screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  reporter: 'list',
});
