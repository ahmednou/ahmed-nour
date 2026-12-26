import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import {
  attachPageMonitors,
  assertNoBrokenImages,
  assertNoHorizontalOverflow,
  installExamMocks,
  startMockExam,
  MOCK_Q2_ID
} from './helpers/mock-exam.mjs';
import { makeNotebookPhotoPng } from './helpers/image-gen.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const MAIN_PAGES = ['index.html', 'exam.html', 'student.html', 'lessons.html', 'calc.html'];

const STUDENT_JS_FILES = [
  'assets/core/exam-core.js',
  'assets/core/grades.js',
  'assets/core/math-html.js',
  'assets/core/portal-login.js',
  'assets/core/calc-engine.js',
  'assets/core/calc-ui.js',
  'assets/exam/student.js',
  'assets/exam/canvas.js',
  'assets/exam/camera.js',
  'assets/exam/student-dash.js'
];

test.describe('Static ES2019 & Syntax Compatibility', () => {
  test('student-facing JS has no ES2020+ syntax traps', () => {
    const violations = [];
    for (const rel of STUDENT_JS_FILES) {
      const code = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      const lines = code.split(/\r?\n/);
      lines.forEach((line, idx) => {
        // Strip single-line comments and string literals roughly for syntax checks
        const stripped = line
          .replace(/\/\/.*$/, '')
          .replace(/'(?:\\.|[^'\\])*'/g, "''")
          .replace(/"(?:\\.|[^"\\])*"/g, '""')
          .replace(/`(?:\\.|[^`\\])*`/g, '``');
        if (/\?\.[A-Za-z_$\[(]/.test(stripped)) {
          violations.push(`${rel}:${idx + 1} optional chaining (?.)`);
        }
        if (/\?\?/.test(stripped)) {
          violations.push(`${rel}:${idx + 1} nullish coalescing (??)`);
        }
        if (/\bcatch\s*\{/.test(stripped)) {
          violations.push(`${rel}:${idx + 1} optional catch binding (catch {})`);
        }
        if (/\.matchAll\s*\(/.test(stripped)) {
          violations.push(`${rel}:${idx + 1} String.prototype.matchAll`);
        }
        if (/\b\d+_\d+\b/.test(stripped)) {
          violations.push(`${rel}:${idx + 1} numeric separator`);
        }
      });
    }
    expect(violations, `ES2020+ syntax found:\n${violations.join('\n')}`).toEqual([]);
  });

  test('exam.html has no type="password" inputs that trigger browser Save Password popups', () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'exam.html'), 'utf8');
    expect(html).not.toMatch(/<input[^>]*type=["']password["']/i);
  });
});

test.describe('Device Matrix Page Health & Overflow', () => {
  for (const pagePath of MAIN_PAGES) {
    test(`loads ${pagePath} cleanly with 0 errors, 0 broken images, 0 overflow`, async ({ page }) => {
      const monitors = attachPageMonitors(page);
      await page.goto(`/${pagePath}`, { waitUntil: 'load' });
      await page.waitForTimeout(300);

      await assertNoBrokenImages(page);
      await assertNoHorizontalOverflow(page, pagePath);
      monitors.assertClean();
    });
  }

  test('active exam runner (MCQ, written template, diagram) has 0 overflow & 0 errors', async ({ page }) => {
    await page.addInitScript(() => {
      window.__canvasFillViolations = [];
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        const s = String(text != null ? text : '');
        if (/[\u2066\u2069]|\[frac\(|\[sqrt\(|\[v:/.test(s)) {
          window.__canvasFillViolations.push(s);
        }
        return origFillText.call(this, text, ...rest);
      };
    });
    const monitors = attachPageMonitors(page);
    await installExamMocks(page);
    await startMockExam(page);

    // Brief window.blur while page stays visible (e.g. browser popup) must NOT count as a cheat strike
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(600);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('#strikes-pill')).toContainText('٠');

    // Q1: MCQ with LRI/PDI Latin math + interval notation
    await assertNoBrokenImages(page);
    await assertNoHorizontalOverflow(page, 'active-exam Q1');
    await page.locator('#q-choices .choice-btn').first().click();

    // Q2: Written steps with template boxes + math keypad
    await page.click('#btn-next');
    await expect(page.locator('#q-template-wrap')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'active-exam Q2');

    // Q3: MCQ with diagram image
    await page.click('#btn-next');
    await expect(page.locator('#q-label')).toContainText('سؤال 3');
    await page.waitForTimeout(350);
    await assertNoBrokenImages(page);
    await assertNoHorizontalOverflow(page, 'active-exam Q3');

    const canvasViolations = await page.evaluate(() => window.__canvasFillViolations || []);
    expect(canvasViolations, `Unsafe Canvas fillText BiDi/shortcode strings: ${JSON.stringify(canvasViolations)}`).toEqual([]);

    monitors.assertClean();
  });

  test('student dashboard authenticated view has 0 overflow & 0 errors', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await installExamMocks(page);
    await page.goto('/student.html', { waitUntil: 'load' });
    await page.fill('#dash-phone', '01012345678');
    await page.fill('#dash-pin', '4321');
    await page.click('#btn-dash-login');

    await expect(page.locator('#dash-home')).toBeVisible();
    await expect(page.locator('#btn-stu-calc')).toBeVisible();
    await expect(page.locator('#btn-stu-calc')).toHaveAttribute('href', 'calc.html');
    await assertNoBrokenImages(page);
    await assertNoHorizontalOverflow(page, 'student-dash home');

    await page.click('[data-stu-tab="honor"]');
    await expect(page.locator('#stu-pane-honor')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'student-dash honor');

    await page.click('[data-stu-tab="badges"]');
    await expect(page.locator('#stu-pane-badges')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'student-dash badges');

    await page.click('[data-stu-tab="history"]');
    await expect(page.locator('#stu-pane-history')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'student-dash history');

    await page.click('.view-detail-btn');
    await expect(page.locator('#dash-detail')).toBeVisible();
    await page.click('.q-expand-btn');
    await assertNoHorizontalOverflow(page, 'student-dash detail');

    monitors.assertClean();
  });

  test('Android 6 legacy API fallback (no ImageCapture, no createImageBitmap)', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        delete window.ImageCapture;
      } catch (_e) {
        // ignore
      }
      window.ImageCapture = undefined;
      try {
        delete window.createImageBitmap;
      } catch (_e) {
        // ignore
      }
      window.createImageBitmap = undefined;
    });

    const monitors = attachPageMonitors(page);

    for (const pagePath of MAIN_PAGES) {
      await page.goto(`/${pagePath}`, { waitUntil: 'load' });
      await page.waitForTimeout(200);
      await assertNoBrokenImages(page);
      await assertNoHorizontalOverflow(page, `legacy-${pagePath}`);
    }

    const tracker = await installExamMocks(page);
    await startMockExam(page);
    await page.click('#btn-next'); // Q2 (written_steps with require_photo)
    await page.click('#btn-camera');
    await expect(page.locator('#cam-file-input')).toBeAttached();

    const validPhoto = makeNotebookPhotoPng(480, 360);
    await page.setInputFiles('#cam-file-input', {
      name: 'handwritten-legacy.png',
      mimeType: 'image/png',
      buffer: validPhoto
    });

    await expect(page.locator('#cam-crop-bar')).toBeVisible();
    await page.click('#cam-confirm');

    await expect.poll(() => tracker.uploadedPhotos.length).toBe(1);
    expect(tracker.uploadedPhotos[0].size).toBeGreaterThan(500);
    expect(tracker.uploadedPhotos[0].isJpeg).toBe(true);
    await expect(page.locator('#q-photo-preview')).toBeVisible();
    await expect(page.locator('#q-photo-error')).toBeHidden();

    const hasLegacyError = await page.evaluate(() => ({
      imgCap: typeof window.ImageCapture,
      cib: typeof window.createImageBitmap
    }));
    expect(hasLegacyError.imgCap).toBe('undefined');
    expect(hasLegacyError.cib).toBe('undefined');

    monitors.assertClean();
  });
});
