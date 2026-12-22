import { test, expect } from '@playwright/test';
import {
  attachPageMonitors,
  assertNoBrokenImages,
  assertNoHorizontalOverflow,
  installExamMocks,
  startMockExam
} from './helpers/mock-exam.mjs';

const WHATSAPP_PROFILES = [
  {
    name: 'Android WhatsApp In-App',
    engine: 'chromium',
    viewport: { width: 360, height: 800 },
    userAgent:
      'Mozilla/5.0 (Linux; Android 12; SM-A525F Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.24.78',
    expectedHint: /Chrome/i
  },
  {
    name: 'iOS WhatsApp In-App',
    engine: 'webkit',
    viewport: { width: 390, height: 844 },
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/2.24.24.80',
    expectedHint: /Safari/i
  }
];

test.describe('WhatsApp In-App Browser Detection', () => {
  for (const profile of WHATSAPP_PROFILES) {
    test(`${profile.name}: shows Chrome/Safari warning banner & confirmation gate`, async ({ playwright, baseURL }) => {
      const browser = await playwright[profile.engine].launch();
      const context = await browser.newContext({
        baseURL,
        viewport: profile.viewport,
        hasTouch: true,
        isMobile: true,
        userAgent: profile.userAgent
      });
      const page = await context.newPage();

      try {
        const monitors = attachPageMonitors(page);
        await installExamMocks(page);

        for (const p of ['index.html', 'student.html', 'lessons.html']) {
          await page.goto(`/${p}`, { waitUntil: 'load' });
          await assertNoBrokenImages(page);
          await assertNoHorizontalOverflow(page, `${profile.name} ${p}`);
        }

        await page.goto('/exam.html?exam=11111111-1111-4111-8111-111111111111', { waitUntil: 'load' });
        const banner = page.locator('#inapp-banner');
        await expect(banner).toBeVisible();
        await expect(banner).toContainText('واتساب');
        await expect(banner).toContainText(profile.expectedHint);
        await expect(page.locator('#btn-open-chrome')).toBeVisible();
        await expect(page.locator('#btn-copy-link')).toBeVisible();
        await assertNoHorizontalOverflow(page, `${profile.name} exam.html`);

        // Clicking start must show confirmation gate before opening exam
        await page.fill('#inp-name', 'يوسف محمد علي');
        await page.selectOption('#inp-grade', '1s');
        await page.fill('#inp-phone', '01012345678');
        await page.fill('#inp-guardian', '01098765432');
        await page.fill('#inp-reg-pin', '4321');
        await page.fill('#inp-reg-pin2', '4321');
        await page.click('#btn-start');

        const confirmBox = page.locator('#inapp-confirm-box');
        await expect(confirmBox).toBeVisible();
        await expect(confirmBox).toContainText(profile.expectedHint);
        await expect(page.locator('#screen-exam')).toBeHidden();

        // Explicit continue opens mandatory rules gate before exam timer starts
        await page.click('#btn-continue-inapp');
        await expect(page.locator('#screen-gate')).toBeVisible();
        await expect(page.locator('#btn-gate-start')).toBeDisabled();
        const gateChecks = page.locator('#screen-gate .rule-chk');
        const gateCount = await gateChecks.count();
        for (let i = 0; i < gateCount; i++) {
          await gateChecks.nth(i).check();
        }
        await expect(page.locator('#btn-gate-start')).toBeEnabled({ timeout: 8000 });
        await page.click('#btn-gate-start');
        await expect(page.locator('#screen-exam')).toBeVisible();
        await expect(page.locator('#exam-hud')).toBeVisible();
        monitors.assertClean();
      } finally {
        await context.close();
        await browser.close();
      }
    });
  }
});
