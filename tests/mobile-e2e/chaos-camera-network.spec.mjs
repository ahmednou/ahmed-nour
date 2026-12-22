import { test, expect } from '@playwright/test';
import {
  attachPageMonitors,
  installExamMocks,
  startMockExam,
  MOCK_ATTEMPT_ID,
  MOCK_Q1_ID,
  MOCK_Q2_ID
} from './helpers/mock-exam.mjs';
import { makeSolidBlackPng, makeNotebookPhotoPng } from './helpers/image-gen.mjs';

test.describe('Chaos Suite — Camera & Offline Resilience', () => {
  test('Chaos 1A: rejects pure black live camera stream and blocks upload', async ({ page }) => {
    await page.addInitScript(() => {
      const canCapture = typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
      if (!canCapture) {
        window.__skipLiveStreamTest = true;
        return;
      }
      const fakeStreamFn = async () => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 240;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, c.width, c.height);
        // Keep drawing black frames so captureStream stays active
        const interval = setInterval(() => {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, c.width, c.height);
        }, 100);
        const stream = c.captureStream(15);
        stream.getTracks().forEach((t) => {
          const origStop = t.stop.bind(t);
          t.stop = () => {
            clearInterval(interval);
            origStop();
          };
        });
        return stream;
      };
      if (!navigator.mediaDevices) {
        Object.defineProperty(navigator, 'mediaDevices', {
          value: { getUserMedia: fakeStreamFn },
          configurable: true
        });
      } else {
        navigator.mediaDevices.getUserMedia = fakeStreamFn;
      }
    });

    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);
    await startMockExam(page);

    const skippedLive = await page.evaluate(() => Boolean(window.__skipLiveStreamTest));
    test.skip(skippedLive, 'HTMLCanvasElement.captureStream not supported on this engine (covered by Chaos 1B file-path)');

    await page.click('#btn-next'); // Q2 written_steps
    await page.click('#btn-camera');

    const snapBtn = page.locator('#cam-snap');
    await expect(snapBtn).toBeEnabled({ timeout: 8000 });
    await snapBtn.click();

    await expect(page.locator('#cam-inline-error')).toBeVisible();
    await expect(page.locator('#cam-inline-error')).toContainText('سوداء');
    await expect(page.locator('#cam-crop-bar')).toBeHidden();
    expect(tracker.uploadUrlCalls.length).toBe(0);
    expect(tracker.uploadedPhotos.length).toBe(0);

    await page.click('#cam-close');
    monitors.assertClean();
  });

  test('Chaos 1B: rejects black image in file/crop path and blocks upload', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);
    await startMockExam(page);

    await page.click('#btn-next'); // Q2 written_steps
    await page.click('#btn-camera');

    const blackPng = makeSolidBlackPng(320, 240);
    await page.setInputFiles('#cam-file-input', {
      name: 'black-frame.png',
      mimeType: 'image/png',
      buffer: blackPng
    });

    await expect(page.locator('#cam-inline-error')).toBeVisible();
    await expect(page.locator('#cam-inline-error')).toContainText('سوداء');
    await expect(page.locator('#cam-crop-bar')).toBeHidden();
    expect(tracker.uploadUrlCalls.length).toBe(0);
    expect(tracker.uploadedPhotos.length).toBe(0);

    await page.click('#cam-close');
    monitors.assertClean();
  });

  test('Chaos 2: canvas.toBlob returning null falls back to toDataURL -> Blob with size > 0', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = function (cb) {
        setTimeout(() => cb(null), 0);
      };
    });

    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);
    await startMockExam(page);

    await page.click('#btn-next'); // Q2 written_steps
    await page.click('#btn-camera');

    const notebookPng = makeNotebookPhotoPng(480, 360);
    await page.setInputFiles('#cam-file-input', {
      name: 'notebook-solution.png',
      mimeType: 'image/png',
      buffer: notebookPng
    });

    await expect(page.locator('#cam-crop-bar')).toBeVisible();
    await page.click('#cam-confirm');

    await expect.poll(() => tracker.uploadedPhotos.length).toBe(1);
    expect(tracker.uploadedPhotos[0].size).toBeGreaterThan(500);
    expect(tracker.uploadedPhotos[0].isJpeg).toBe(true);
    await expect(page.locator('#q-photo-preview')).toBeVisible();
    await expect(page.locator('#q-photo-error')).toBeHidden();
    monitors.assertClean();
  });

  test('Chaos 3: offline mode shows #sync-banner, preserves local answers, and blocks silent manual submit', async ({ page, context }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);
    await startMockExam(page);

    // Upload required photo on Q2 while still online so readiness check passes
    await page.click('#btn-next'); // Q2
    await page.click('#btn-camera');
    await page.setInputFiles('#cam-file-input', {
      name: 'q2-steps.png',
      mimeType: 'image/png',
      buffer: makeNotebookPhotoPng(480, 360)
    });
    await expect(page.locator('#cam-crop-bar')).toBeVisible();
    await page.click('#cam-confirm');
    await expect.poll(() => tracker.uploadedPhotos.length).toBe(1);
    await expect(page.locator('#sync-banner')).toBeHidden();

    // Disconnect internet
    monitors.setOfflineExpected(true);
    tracker.offline = true;
    await context.setOffline(true);

    // Answer Q2 template box, Q1 MCQ, and Q3 MCQ while offline
    await page.fill('#q-template input.template-box', '13');
    await page.click('#btn-prev'); // Q1
    await page.locator('#q-choices .choice-btn').nth(2).click(); // '٤'
    await page.click('#btn-next'); // Q2
    await page.click('#btn-next'); // Q3
    await page.locator('#q-choices .choice-btn').first().click(); // '١٠ سم'

    // Wait for debounced sync attempt to fail and reveal #sync-banner
    const syncBanner = page.locator('#sync-banner');
    await expect(syncBanner).toBeVisible({ timeout: 10000 });
    await expect(syncBanner).toContainText('تعذر حفظ إجاباتك على السيرفر');

    // Verify local draft preserved in localStorage
    const savedDraft = await page.evaluate((attemptId) => {
      const raw = localStorage.getItem(`exam_draft_${attemptId}`);
      return raw ? JSON.parse(raw) : null;
    }, MOCK_ATTEMPT_ID);
    expect(savedDraft).toBeTruthy();
    expect(savedDraft[MOCK_Q1_ID].selected_choice).toBe('٤');
    expect(savedDraft[MOCK_Q1_ID].dirty).toBe(true);
    expect(savedDraft[MOCK_Q2_ID].template_values.x).toBe('13');
    expect(savedDraft[MOCK_Q2_ID].dirty).toBe(true);

    // Attempt manual submit while offline -> confirmation box appears first, then submit is blocked
    await page.click('#btn-submit');
    await expect(page.locator('#submit-confirm-box')).toBeVisible();
    await page.click('#btn-submit-confirm');
    await expect(page.locator('#submit-error')).toContainText('تعذر حفظ جميع إجاباتك على السيرفر', { timeout: 10000 });
    expect(tracker.submitCalls.length).toBe(0);
    await expect(page.locator('#screen-done')).toBeHidden();

    // Reconnect and verify auto-sync clears banner & allows submission
    tracker.offline = false;
    await context.setOffline(false);
    monitors.setOfflineExpected(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    await expect(syncBanner).toBeHidden({ timeout: 10000 });

    // Confirm local UI answers stayed intact
    await page.click('#btn-prev'); // Q2
    await expect(page.locator('#q-template input.template-box')).toHaveValue('13');
    await page.click('#btn-prev'); // Q1
    await expect(page.locator('#q-choices .choice-btn').nth(2)).toHaveClass(/selected/);

    // Now manual submit succeeds after confirmation
    await page.click('#btn-submit');
    await expect(page.locator('#submit-confirm-box')).toBeVisible();
    await page.click('#btn-submit-confirm');
    await expect(page.locator('#screen-done')).toBeVisible({ timeout: 10000 });
    expect(tracker.submitCalls.length).toBe(1);
    monitors.assertClean();
  });
});
