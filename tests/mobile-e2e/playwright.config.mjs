import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.MOBILE_E2E_PORT || 4173);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  expect: {
    timeout: 10000
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: './reports/html', open: 'never' }],
    ['json', { outputFile: './reports/results.json' }]
  ],
  use: {
    baseURL: BASE_URL,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 10000,
    navigationTimeout: 20000
  },
  outputDir: './reports/artifacts',
  webServer: {
    command: 'node serve-static.mjs',
    url: `${BASE_URL}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 15000
  },
  projects: [
    {
      name: 'android-legacy-320',
      testIgnore: /whatsapp-inapp\.spec\.mjs/,
      use: {
        browserName: 'chromium',
        viewport: { width: 320, height: 568 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
        userAgent:
          'Mozilla/5.0 (Linux; Android 6.0.1; SM-G532F Build/MMB29T) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80.0.3987.99 Mobile Safari/537.36'
      }
    },
    {
      name: 'android-mid-360',
      testIgnore: /whatsapp-inapp\.spec\.mjs/,
      use: {
        browserName: 'chromium',
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 3,
        userAgent:
          'Mozilla/5.0 (Linux; Android 12; SM-A325F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
      }
    },
    {
      name: 'android-mid-393',
      testIgnore: /whatsapp-inapp\.spec\.mjs/,
      use: {
        browserName: 'chromium',
        viewport: { width: 393, height: 873 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2.75,
        userAgent:
          'Mozilla/5.0 (Linux; Android 13; 2201117TY) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36'
      }
    },
    {
      name: 'iphone-se-webkit',
      testIgnore: /whatsapp-inapp\.spec\.mjs/,
      use: {
        ...devices['iPhone SE'],
        browserName: 'webkit'
      }
    },
    {
      name: 'iphone-14-webkit',
      testIgnore: /whatsapp-inapp\.spec\.mjs/,
      use: {
        ...devices['iPhone 14'],
        browserName: 'webkit'
      }
    },
    {
      name: 'whatsapp-inapp',
      testMatch: /whatsapp-inapp\.spec\.mjs/,
      use: {
        browserName: 'chromium',
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true
      }
    }
  ]
});
