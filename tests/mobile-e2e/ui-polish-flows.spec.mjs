import { test, expect } from '@playwright/test';
import {
  attachPageMonitors,
  assertNoHorizontalOverflow,
  installExamMocks,
  startMockExam,
  MOCK_EXAM_ID
} from './helpers/mock-exam.mjs';

test.describe('Frozen Regression Suite — UI Polish, Parent-Phone-Only, Command Center & Mobile Grading', () => {
  test('Main portal (/): >=24px register toggle, specific validation, top back button & parent-phone-only signup', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);

    await page.goto('/index.html', { waitUntil: 'load' });
    await assertNoHorizontalOverflow(page, 'portal-login');

    const regBtn = page.locator('#open-register-btn');
    const box = await regBtn.boundingBox();
    expect(box && box.height, 'register toggle height must be >= 24px').toBeGreaterThanOrEqual(24);

    // Specific short phone error
    await page.fill('#portal-identifier', '01012');
    await page.fill('#portal-secret', '12');
    await page.click('#btn-portal-login');
    await expect(page.locator('#portal-login-error')).toContainText('١١ رقماً');

    // Open register mode -> back button visible above fold -> switch to parent-phone-only
    await regBtn.click();
    await expect(page.locator('#back-to-login-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'portal-register');

    await page.fill('#reg-name', 'يوسف محمد علي');
    await page.selectOption('#reg-grade', '1s');
    await page.fill('#reg-guardian', '01098765432');
    await page.click('#portal-has-phone-no');
    await expect(page.locator('#reg-phone')).toBeHidden();
    await page.fill('#reg-pin', '4321');
    await page.fill('#reg-pin2', '4321');

    // Prevent leaving page on redirect assertion by intercepting navigation or waiting for payload
    await Promise.all([
      page.waitForURL(/student\.html/, { timeout: 10000 }),
      page.click('#btn-portal-register')
    ]);

    expect(tracker.dashboardCalls.length).toBeGreaterThan(0);
    const regCall = tracker.dashboardCalls.find((c) => c.action === 'register');
    expect(regCall).toBeTruthy();
    expect(regCall.uses_guardian_phone).toBe(true);
    expect(regCall.student_phone).toBe('01098765432');
    expect(regCall.guardian_phone).toBe('01098765432');
    monitors.assertClean();
  });

  test('Exam entry (/exam.html): home link hides in gate/exam, compact notice, parent-phone-only register', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);

    await page.goto(`/exam.html?exam=${MOCK_EXAM_ID}`, { waitUntil: 'load' });
    await expect(page.locator('#btn-exam-home')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'exam-login');

    await page.fill('#inp-name', 'عمر طارق إبراهيم');
    await page.selectOption('#inp-grade', '1s');
    await page.fill('#inp-guardian', '01123456789');
    await page.click('#exam-has-phone-no');
    await expect(page.locator('#inp-phone')).toBeHidden();
    await page.fill('#inp-reg-pin', '5678');
    await page.fill('#inp-reg-pin2', '5678');
    await page.click('#btn-start');

    await expect(page.locator('#screen-gate')).toBeVisible();
    await expect(page.locator('#btn-exam-home')).toBeHidden();
    const gateChecks = page.locator('#screen-gate .rule-chk');
    const gateCount = await gateChecks.count();
    for (let i = 0; i < gateCount; i++) {
      await gateChecks.nth(i).check();
    }
    await expect(page.locator('#btn-gate-start')).toBeEnabled({ timeout: 8000 });
    await page.click('#btn-gate-start');
    await expect(page.locator('#screen-exam')).toBeVisible();
    await expect(page.locator('#btn-exam-home')).toBeHidden();
    const authCall = tracker.authCalls[0];
    expect(authCall.uses_guardian_phone).toBe(true);
    expect(authCall.student_phone).toBe('01123456789');
    expect(authCall.guardian_phone).toBe('01123456789');
    monitors.assertClean();
  });

  test('Student portal (/student.html): has back-to-home link and updated phone label', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await page.goto('/student.html', { waitUntil: 'load' });
    await expect(page.locator('a[href="index.html"]')).toBeVisible();
    await expect(page.locator('#dash-login')).toContainText('ولي الأمر');
    await assertNoHorizontalOverflow(page, 'student-login');
    monitors.assertClean();
  });

  test('Teacher dashboard (/teacher.html): Command Center exam sync + live-first grid & Review card zero-scroll order', async ({ page }) => {
    const monitors = attachPageMonitors(page);

    const nowMs = Date.now();
    const isoOffset = (mins) => new Date(nowMs + mins * 60000).toISOString();
    const MOCK_EXAMS = [
      { id: 'ex-sched-1', title: 'امتحان مجدول ٢', grade_level: '1s', short_code: '1s2', duration_minutes: 60, is_published: true, open_at: isoOffset(120), close_at: isoOffset(300), created_at: isoOffset(-5) },
      { id: 'ex-live-1', title: 'امتحان مفتوح الآن ١', grade_level: '1s', short_code: '1s1', duration_minutes: 60, is_published: true, open_at: isoOffset(-60), close_at: isoOffset(120), created_at: isoOffset(-10) },
      { id: 'ex-closed-1', title: 'امتحان منتهي قديم', grade_level: '3s', short_code: '3s', duration_minutes: 90, is_published: true, open_at: isoOffset(-500), close_at: isoOffset(-100), created_at: isoOffset(-20) }
    ];
    const MOCK_ATTEMPTS_LIVE = [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        exam_id: 'ex-live-1',
        status: 'awaiting_teacher',
        started_at: isoOffset(-40),
        submitted_at: isoOffset(-10),
        cheat_exit_count: 0,
        student: { full_name: 'ملك ممدوح عبدالصبور', student_phone: '01012345678', guardian_phone: '01098765432' },
        version: { version_number: 1, questions: [{ id: 'q-1', max_points: 3 }, { id: 'q-2', max_points: 1 }] },
        answers: [
          {
            id: 'ans-1',
            question_id: 'q-1',
            selected_choice: null,
            template_values: { x: '4' },
            ai_score: null,
            teacher_score: null,
            ai_uncertain: true,
            ai_feedback_ar: 'خطوات واضحة',
            question: {
              order_index: 1,
              question_type: 'written_steps',
              prompt_text: 'أوجد قيمة س: ٢س = ٨',
              max_points: 3,
              correct_answer: 'س = ٤',
              reference_steps: '[law] اقسم الطرفين على ٢ [/law]\nالخطوة ١: س = ٤'
            }
          },
          {
            id: 'ans-2',
            question_id: 'q-2',
            selected_choice: '٥',
            ai_score: 1,
            teacher_score: 1,
            ai_uncertain: false,
            question: { order_index: 2, question_type: 'written_steps', prompt_text: 'سؤال ٢', max_points: 1, correct_answer: '٥', reference_steps: '' }
          }
        ],
        events: []
      }
    ];

    // Mock Supabase JS client & Auth/REST for teacher.html offline E2E check
    await page.addInitScript(() => {
      localStorage.setItem('sb-vwllrylmwvazedvyakfz-auth-token', JSON.stringify({
        access_token: 'mock-jwt',
        refresh_token: 'mock-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'teacher-1', email: 'teacher@example.com' }
      }));
    });

    // Mock esm.sh Supabase JS SDK so teacher.html never hangs on external CDN in offline E2E runs
    await page.route('https://esm.sh/**', async (route) => {
      const mockSdk = `
        export function createClient(baseUrl) {
          function readStoredSession() {
            try {
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && /^sb-.*-auth-token$/i.test(k)) {
                  return JSON.parse(localStorage.getItem(k) || 'null');
                }
              }
            } catch (_e) {}
            return null;
          }
          function buildQuery(table) {
            const params = [];
            let singleMode = false;
            const run = async () => {
              const qs = params.length ? '?' + params.join('&') : '';
              const res = await fetch(baseUrl + '/rest/v1/' + table + qs);
              const data = await res.json();
              return { data: singleMode && Array.isArray(data) ? (data[0] || null) : data, error: null };
            };
            const q = {
              select(cols) { params.push('select=' + encodeURIComponent(cols || '*')); return q; },
              eq(col, val) { params.push(encodeURIComponent(col) + '=eq.' + encodeURIComponent(val)); return q; },
              ilike(col, val) { params.push(encodeURIComponent(col) + '=ilike.' + encodeURIComponent(val)); return q; },
              order(col, opts) { params.push('order=' + encodeURIComponent(col) + (opts && opts.ascending === false ? '.desc' : '.asc')); return q; },
              maybeSingle() { singleMode = true; return run(); },
              then(resolve, reject) { return run().then(resolve, reject); }
            };
            return q;
          }
          return {
            auth: {
              onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
              async getSession() { return { data: { session: readStoredSession() } }; },
              async signInWithPassword() { return { data: { user: null }, error: null }; },
              async signOut() { return { error: null }; }
            },
            from: buildQuery,
            functions: {
              async invoke(name, opts) {
                const res = await fetch(baseUrl + '/functions/v1/' + name, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify((opts && opts.body) || {})
                });
                return { data: await res.json(), error: null };
              }
            }
          };
        }
      `;
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: mockSdk
      });
    });

    await page.route('https://vwllrylmwvazedvyakfz.supabase.co/**', async (route) => {
      const url = route.request().url();
      const cors = { 'Access-Control-Allow-Origin': '*' };
      if (url.includes('/auth/v1/user')) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: 'teacher-1', email: 'teacher@example.com' }) });
      }
      if (url.includes('/rest/v1/teacher_allowlist')) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ email: 'teacher@example.com' }) });
      }
      if (url.includes('/rest/v1/students')) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify([]) });
      }
      if (url.includes('/rest/v1/exams')) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(MOCK_EXAMS) });
      }
      if (url.includes('/rest/v1/exam_attempts')) {
        const isLive = url.includes('ex-live-1');
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(isLive ? MOCK_ATTEMPTS_LIVE : []) });
      }
      if (url.includes('/functions/v1/teacher-api-keys')) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ keys: [], summary: { remaining: 20 } }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify([]) });
    });

    await page.goto('/teacher.html', { waitUntil: 'load' });
    await expect(page.locator('#dash-main')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('a[href="index.html"]')).toBeVisible();

    // Command center defaults to the LIVE exam (not newest scheduled) & renders live first
    const cmdSel = page.locator('#cmd-exam-select');
    await expect(cmdSel).toHaveValue('ex-live-1');
    await expect(page.locator('#command-workspace')).toContainText('ملك ممدوح عبدالصبور');

    const gridCards = page.locator('#command-workspace .cmd-exam-card');
    await expect(gridCards).toHaveCount(2); // closed exam excluded
    await expect(gridCards.nth(0)).toContainText('امتحان مفتوح الآن ١');

    // Switching Command Center dropdown clears/updates attempts list
    await cmdSel.selectOption('ex-sched-1');
    await expect(page.locator('#command-workspace')).toContainText('لا توجد محاولات مسجّلة');

    // Switch back to live exam & wait for attempts to reload, then open mobile grading card
    await cmdSel.selectOption('ex-live-1');
    await expect(page.locator('#command-workspace')).toContainText('ملك ممدوح عبدالصبور');
    await page.locator('.cmd-open-att-btn').first().click();
    await expect(page.locator('.tinder-card')).toBeVisible();

    // Right answer visible immediately, steps hidden inside collapsed <details>, score pills ABOVE <details>
    await expect(page.locator('.tinder-model-wrap .model-final')).toContainText('س = ٤');
    const stepsDetails = page.locator('.tinder-card details.steps-toggle-details');
    await expect(stepsDetails).toBeVisible();
    await expect(stepsDetails).not.toHaveAttribute('open', '');

    const scoreBox = await page.locator('.tinder-score-section').boundingBox();
    const detailsBox = await stepsDetails.boundingBox();
    expect(scoreBox && detailsBox && scoreBox.y < detailsBox.y, 'grade controls must appear above collapsed steps').toBe(true);

    const canSynthTouch = await page.evaluate(() => {
      try {
        new Touch({ identifier: 0, target: document.body, clientX: 0, clientY: 0 });
        return true;
      } catch (_e) {
        return false;
      }
    });
    if (canSynthTouch) {
      // Small 60px touch swipe must NOT advance from Question 1 to Question 2
      await page.locator('.tinder-card').evaluate((el) => {
        const mkTouch = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [mkTouch(250, 200)], bubbles: true }));
        el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [mkTouch(190, 200)], bubbles: true }));
      });
      await expect(page.locator('.tinder-prompt')).toContainText('أوجد قيمة س');

      // Deliberate 140px horizontal swipe DOES advance to Question 2
      await page.locator('.tinder-card').evaluate((el) => {
        const mkTouch = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [mkTouch(280, 200)], bubbles: true }));
        el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [mkTouch(130, 205)], bubbles: true }));
      });
      await expect(page.locator('.tinder-prompt')).toContainText('سؤال ٢');
      await page.locator('.tinder-card details.steps-toggle-details summary').click();
      await expect(page.locator('.tinder-card details.steps-toggle-details')).toContainText('لا توجد خطوات مسجّلة لهذا السؤال.');
    }

    await assertNoHorizontalOverflow(page, 'teacher-command-review');
    monitors.assertClean();
  });

  test('Exam submission: allows submitting with unanswered questions after confirmation warning', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page);
    await startMockExam(page);

    // Answer only Q1, leaving Q2 and Q3 unanswered
    await page.locator('#q-choices .choice-btn').first().click();

    await page.click('#btn-submit');
    await expect(page.locator('#submit-confirm-box')).toBeVisible();
    await expect(page.locator('#submit-confirm-msg')).toContainText('١ من ٣');
    await expect(page.locator('#submit-confirm-msg')).toContainText('٢، ٣');

    await page.click('#btn-submit-confirm');
    await expect(page.locator('#screen-done')).toBeVisible({ timeout: 10000 });
    expect(tracker.submitCalls.length).toBe(1);
    monitors.assertClean();
  });

  test('Standalone calculator (calc.html): renders and evaluates 2D templates, EQN exact surd, and MATRIX 3x3 det with 0 overflow', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await page.goto('/calc.html', { waitUntil: 'load' });
    await assertNoHorizontalOverflow(page, 'calc.html initial');

    const calcShell = page.locator('.calc-991-shell');
    await expect(calcShell).toBeVisible();
    await expect(calcShell.locator('[data-key="frac"] .calc-key-frac-ico')).toBeVisible();

    // COMP 2D stacked fraction: frac -> 1 -> down -> 2 -> right -> + -> frac -> 1 -> down -> 3 -> = -> 5/6
    await calcShell.locator('[data-key="frac"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await calcShell.locator('[data-key="down"]').click();
    await calcShell.locator('[data-key="2"]').click();
    await calcShell.locator('[data-key="right"]').click();
    await calcShell.locator('[data-key="add"]').click();
    await calcShell.locator('[data-key="frac"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await calcShell.locator('[data-key="down"]').click();
    await calcShell.locator('[data-key="3"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('5');
    await expect(calcShell.locator('[data-role="result"]')).toContainText('6');
    await calcShell.locator('[data-key="sd"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('0.8333');

    // COMP 2D integral on LCD: ∫_0^2 (X^2) dx = 8/3
    await calcShell.locator('[data-key="ac"]').click();
    await calcShell.locator('[data-key="integral"]').click();
    await expect(calcShell.locator('.casio-int')).toBeVisible();
    await calcShell.locator('[data-key="alpha"]').click();
    await calcShell.locator('[data-key="rparen"]').click();
    await calcShell.locator('[data-key="sq"]').click();
    await calcShell.locator('[data-key="down"]').click();
    await calcShell.locator('[data-key="0"]').click();
    await calcShell.locator('[data-key="up"]').click();
    await calcShell.locator('[data-key="2"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('8');
    await expect(calcShell.locator('[data-role="result"]')).toContainText('3');

    // EQN via LCD & keypad: MODE -> 3 (EQN) -> 3 (aX^2+bX+c=0) -> a=1, b=0, c=-2 -> exact surd ±√2
    await calcShell.locator('[data-key="mode"]').click();
    await calcShell.locator('[data-key="3"]').click();
    await calcShell.locator('[data-key="3"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await calcShell.locator('[data-key="0"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await calcShell.locator('[data-key="sub"]').click();
    await calcShell.locator('[data-key="2"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('√');
    await expect(calcShell.locator('[data-role="result"]')).toContainText('2');

    // MATRIX via LCD & keypad: MODE -> 4 (MATRIX) -> 1 (MatA) -> 1 (3x3) -> 9 cells -> AC -> det(MatA) = -2
    await calcShell.locator('[data-key="mode"]').click();
    await calcShell.locator('[data-key="4"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await expect(calcShell.locator('[data-mat-cell]')).toHaveCount(9);
    await calcShell.locator('[data-key="ac"]').click();
    await calcShell.locator('[data-key="shift"]').click();
    await calcShell.locator('[data-key="4"]').click();
    await calcShell.locator('[data-key="7"]').click();
    await calcShell.locator('[data-key="shift"]').click();
    await calcShell.locator('[data-key="4"]').click();
    await calcShell.locator('[data-key="3"]').click();
    await calcShell.locator('[data-key="rparen"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('-2');

    await assertNoHorizontalOverflow(page, 'calc.html after modes');
    monitors.assertClean();
  });

  test('Exam calculator gating: hidden when allow_calculator=false; opens, inserts scalar into written_steps box, causes 0 cheat strikes, and closes live on revocation', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page, { allowCalculator: false });
    await startMockExam(page);

    await expect(page.locator('#btn-toggle-calc')).toBeHidden();
    await page.waitForLoadState('networkidle');

    // Clear active session resume before re-entering exam with allow_calculator: true
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    tracker.allowCalculator = true;
    await startMockExam(page);

    const toggleBtn = page.locator('#btn-toggle-calc');
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();

    const calcPane = page.locator('#exam-calc-pane');
    const calcShell = calcPane.locator('.calc-991-shell');
    await expect(calcPane).not.toHaveClass(/hidden/);
    await expect(calcShell).toBeVisible();
    await assertNoHorizontalOverflow(page, 'exam calc open');

    // On Q1 (MCQ, no active written_steps .template-box): compute 1 + 2 = -> insert button stays disabled
    await calcPane.locator('[data-key="1"]').click();
    await calcPane.locator('[data-key="add"]').click();
    await calcPane.locator('[data-key="2"]').click();
    await calcPane.locator('[data-key="eq"]').click();
    const insertBtn = calcPane.locator('[data-action="insert"]');
    await expect(insertBtn).toBeDisabled();

    // Close sheet on mobile backdrop, move to Q2 (written_steps with .template-box), then re-open calculator
    await calcPane.locator('[data-action="close"]').click();
    await expect(calcShell).toBeHidden();
    await page.click('#btn-next');
    await expect(page.locator('#q-template .template-box')).toBeVisible();
    await toggleBtn.click();
    await expect(calcShell).toBeVisible();

    await calcPane.locator('[data-key="ac"]').click();
    await calcPane.locator('[data-key="3"]').click();
    await calcPane.locator('[data-key="div"]').click();
    await calcPane.locator('[data-key="4"]').click();
    await calcPane.locator('[data-key="eq"]').click();
    await expect(insertBtn).toBeEnabled();

    // Set allowCalculator = false right before inserting so the resulting 1.5s debounced sync revokes it live
    tracker.allowCalculator = false;
    await insertBtn.click();
    await expect(page.locator('#q-template .template-box')).toHaveValue('3/4');

    // Keyboard typing inside calculator must NOT cause cheat strikes
    await calcShell.focus();
    await page.keyboard.press('5');
    await page.keyboard.press('Enter');
    await expect(page.locator('#strikes-pill')).toContainText('٠');

    // Live revocation via automatic debounced student-sync closes calculator & hides button
    await expect(calcShell).toBeHidden({ timeout: 6000 });
    await expect(calcPane).toHaveClass(/hidden/, { timeout: 6000 });
    await expect(toggleBtn).toBeHidden({ timeout: 6000 });
    await expect(page.locator('.exam-shell')).not.toHaveClass(/calc-open/);
    await expect(page.locator('#exam-workspace')).not.toHaveClass(/calc-visible/);

    monitors.assertClean();
  });

  test('Exam calculator button restores after failed submitExam (HTTP 500)', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await installExamMocks(page, { allowCalculator: true });

    let failSubmit = true;
    await page.route('https://vwllrylmwvazedvyakfz.supabase.co/functions/v1/student-submit-grade', async (route) => {
      if (failSubmit) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'خطأ مؤقت في الخادم' })
        });
        return;
      }
      await route.fallback();
    });

    await startMockExam(page);
    const toggleBtn = page.locator('#btn-toggle-calc');
    await expect(toggleBtn).toBeVisible();

    // Answer Q1 so dirty sync runs during submitExam and triggers applyCalculatorPermission(true) while submitting=true
    await page.locator('#q-choices .choice-btn').first().click();

    await page.click('#btn-submit');
    await expect(page.locator('#submit-confirm-box')).toBeVisible();
    await page.click('#btn-submit-confirm');

    await expect(page.locator('#submit-error')).toContainText('خطأ مؤقت في الخادم', { timeout: 10000 });
    await expect(toggleBtn).toBeVisible();

    // Retry submit cleanly after server recovers while calculator is open (e.g. desktop split or timer cutoff)
    failSubmit = false;
    await page.click('#btn-submit');
    await expect(page.locator('#submit-confirm-box')).toBeVisible();
    await toggleBtn.click();
    await expect(page.locator('#exam-calc-pane .calc-991-shell')).toBeVisible();
    await page.evaluate(() => document.getElementById('btn-submit-confirm').click());
    await expect(page.locator('#screen-done')).toBeVisible({ timeout: 10000 });
    await expect(toggleBtn).toBeHidden();
    await expect(page.locator('#exam-calc-pane')).toHaveClass(/hidden/);
    await expect(page.locator('#calc-backdrop')).toHaveClass(/hidden/);

    const summary = monitors.getSummary();
    expect(summary.pageErrors).toEqual([]);
    expect(summary.failedRequests).toEqual([]);
  });

  test('Calculator CMPLX guards COMP-only tools, Enter on button triggers click, and Enter in SOLVE runs LCD solver', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await page.goto('/calc.html', { waitUntil: 'load' });
    const calcShell = page.locator('.calc-991-shell');

    // Switch to CMPLX mode via MODE -> 2 and verify ∫dx / CALC show COMP-only notice on LCD
    await calcShell.locator('[data-key="mode"]').click();
    await calcShell.locator('[data-key="2"]').click();
    await calcShell.locator('[data-key="2"]').click();
    await calcShell.locator('[data-key="add"]').click();
    await calcShell.locator('[data-key="alpha"]').click();
    await calcShell.locator('[data-key="eng"]').click();
    await calcShell.locator('[data-key="eq"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('2+i');

    await calcShell.locator('[data-key="integral"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('COMP');

    await calcShell.locator('[data-key="calc"]').click();
    await expect(calcShell.locator('[data-role="result"]')).toContainText('COMP');

    // Switch back to COMP, focus MODE button and press Enter -> opens MODE LCD menu instead of running '='
    await calcShell.locator('[data-key="mode"]').click();
    await calcShell.locator('[data-key="1"]').click();
    await calcShell.locator('[data-key="mode"]').focus();
    await page.keyboard.press('Enter');
    await expect(calcShell.locator('[data-menu-pick="3"]')).toBeVisible();
    await calcShell.locator('[data-key="mode"]').click();

    // Type X - 7 = 0 on LCD, open SOLVE via SHIFT + CALC -> runs on LCD -> X = 7
    await calcShell.locator('[data-key="alpha"]').click();
    await calcShell.locator('[data-key="rparen"]').click();
    await calcShell.locator('[data-key="sub"]').click();
    await calcShell.locator('[data-key="7"]').click();
    await calcShell.locator('[data-key="alpha"]').click();
    await calcShell.locator('[data-key="calc"]').click();
    await calcShell.locator('[data-key="0"]').click();
    await calcShell.locator('[data-key="shift"]').click();
    await calcShell.locator('[data-key="calc"]').click();
    await expect(calcShell.locator('.casio-lcd-screen')).toContainText('SOLVE');
    await calcShell.focus();
    await page.keyboard.press('Enter');
    await expect(calcShell.locator('[data-role="result"]')).toContainText('7');

    monitors.assertClean();
  });

  test('Exam calculator preserves F12/PrintScreen anti-cheat, keeps mobile focus on insert, and shows insert feedback', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page, { allowCalculator: true });
    await startMockExam(page);

    // Move to Q2 (written_steps with .template-box) and open calculator
    await page.click('#btn-next');
    await expect(page.locator('#q-template input.template-box')).toBeVisible();
    await page.click('#btn-toggle-calc');
    const calcPane = page.locator('#exam-calc-pane');
    await expect(calcPane).not.toHaveClass(/hidden/);

    // Verify focus is inside #exam-calc-pane; Ctrl+C inside calculator must NOT trigger copy_paste warning
    const focusInCalc = await page.evaluate(() => {
      const pane = document.getElementById('exam-calc-pane');
      return Boolean(pane && pane.contains(document.activeElement));
    });
    expect(focusInCalc).toBe(true);
    await page.keyboard.press('Control+c');
    await expect(page.locator('#cheat-banner')).toBeHidden();

    // F12 while focus is inside #exam-calc-pane MUST trigger devtools_key warning banner & sync event
    await page.keyboard.press('F12');
    await expect(page.locator('#cheat-banner')).toBeVisible();
    await expect(page.locator('#cheat-banner')).toContainText('أدوات المطور');

    // Wait > 2s (warn throttle window) then press PrintScreen while focus is inside #exam-calc-pane
    await page.waitForTimeout(2100);
    await calcPane.locator('.calc-991-shell').focus();
    await page.keyboard.press('PrintScreen');
    await expect(page.locator('#cheat-banner')).toBeVisible();
    await expect(page.locator('#cheat-banner')).toContainText('لقطة شاشة');

    await expect.poll(() => {
      const events = tracker.syncCalls.flatMap((c) => c.events || []);
      return events.map((ev) => ev.event_type);
    }, { timeout: 6000 }).toEqual(expect.arrayContaining(['devtools_key', 'screenshot_key']));

    const copyEvents = tracker.syncCalls.flatMap((c) => c.events || []).filter((ev) => ev.event_type === 'copy_paste');
    expect(copyEvents).toEqual([]);

    // Compute 6 + 7 = 13 -> click insert -> shows ✓ تم الإدخال, updates .template-box to '13', and keeps focus in calc on <900px
    await calcPane.locator('[data-key="ac"]').click();
    await calcPane.locator('[data-key="6"]').click();
    await calcPane.locator('[data-key="add"]').click();
    await calcPane.locator('[data-key="7"]').click();
    await calcPane.locator('[data-key="eq"]').click();
    const insertBtn = calcPane.locator('[data-action="insert"]');
    await expect(insertBtn).toBeEnabled();
    await insertBtn.click();

    await expect(insertBtn).toContainText('✓ تم الإدخال');
    await expect(page.locator('#q-template input.template-box')).toHaveValue('13');
    const activeAfterInsert = await page.evaluate(() => {
      const pane = document.getElementById('exam-calc-pane');
      const tpl = document.querySelector('#q-template input.template-box');
      return {
        inCalc: Boolean(pane && pane.contains(document.activeElement)),
        isTpl: document.activeElement === tpl
      };
    });
    expect(activeAfterInsert.isTpl).toBe(false);
    expect(activeAfterInsert.inCalc).toBe(true);

    monitors.assertClean();
  });
});
