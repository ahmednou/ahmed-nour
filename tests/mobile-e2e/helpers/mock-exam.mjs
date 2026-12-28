import { expect } from '@playwright/test';

export const MOCK_EXAM_ID = '11111111-1111-4111-8111-111111111111';
export const MOCK_ATTEMPT_ID = '22222222-2222-4222-8222-222222222222';
export const MOCK_Q1_ID = '33333333-3333-4333-8333-333333333301';
export const MOCK_Q2_ID = '33333333-3333-4333-8333-333333333302';
export const MOCK_Q3_ID = '33333333-3333-4333-8333-333333333303';

export const MOCK_QUESTIONS = [
  {
    id: MOCK_Q1_ID,
    order_index: 1,
    question_type: 'mcq',
    max_points: 1,
    require_photo: false,
    prompt_text: 'ما معادلة محور تماثل الدالة التربيعية \u2066f\u2069 حيث \u2066f(x) = (x - 5)^2 + 2\u2069 وينتمي إلى ]−∞ ، ٥[ ؟',
    choices: ['٢', '٣', '٤', '٥'],
    diagram_url: null,
    answer_template: null
  },
  {
    id: MOCK_Q2_ID,
    order_index: 2,
    question_type: 'written_steps',
    max_points: 3,
    require_photo: true,
    prompt_text: 'أوجد مجموعة الحل للمعادلة: [frac(س + ١; ٢)] = ٣ + √(١٦) مع كتابة الخطوات.',
    choices: null,
    diagram_url: null,
    answer_template: [
      { type: 'text', val: 'س =' },
      { type: 'box', id: 'x', placeholder: 'الناتج' }
    ]
  },
  {
    id: MOCK_Q3_ID,
    order_index: 3,
    question_type: 'mcq_with_steps',
    max_points: 2,
    require_photo: false,
    prompt_text: 'في الشكل المقابل: إذا كان أ ب = ٦ سم ، ب جـ = ٨ سم، أوجد أ جـ',
    choices: ['١٠ سم', '١٢ سم', '١٤ سم', '١٦ سم'],
    diagram_url: 'assets/exam-diagrams/g1-term1/q08.png',
    answer_template: null
  }
];

export function attachPageMonitors(page, { allowOfflineErrors = false } = {}) {
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  const failedRequests = [];
  let offlineExpected = allowOfflineErrors;

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (offlineExpected && /ERR_INTERNET_DISCONNECTED|Failed to load resource|fetch/i.test(txt)) {
        return;
      }
      consoleErrors.push(txt);
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(String(err && err.stack ? err.stack : err));
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  page.on('requestfailed', (req) => {
    const failureText = req.failure() ? req.failure().errorText : 'FAILED';
    if (
      offlineExpected &&
      /ERR_INTERNET_DISCONNECTED|ERR_FAILED|aborted|Blocked by Web Inspector|Load failed|cancelled/i.test(failureText)
    ) {
      return;
    }
    failedRequests.push(`${failureText} ${req.url()}`);
  });

  return {
    setOfflineExpected(flag) {
      offlineExpected = Boolean(flag);
    },
    assertClean() {
      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(httpErrors, `HTTP >=400 responses: ${httpErrors.join(' | ')}`).toEqual([]);
      expect(failedRequests, `Failed requests: ${failedRequests.join(' | ')}`).toEqual([]);
    },
    getSummary() {
      return { consoleErrors, pageErrors, httpErrors, failedRequests };
    }
  };
}

export async function assertNoBrokenImages(page) {
  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs
      .filter((img) => {
        const src = img.getAttribute('src');
        if (!src) return false;
        const style = window.getComputedStyle(img);
        if (style.display === 'none' || img.classList.contains('hidden')) return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src'));
  });
  expect(broken, `Broken images: ${broken.join(', ')}`).toEqual([]);
}

export async function assertNoHorizontalOverflow(page, label = '') {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body ? document.body.scrollWidth : 0
  }));
  expect(
    metrics.scrollWidth,
    `${label} horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

export async function installExamMocks(page, baseOriginOrOpts = 'http://127.0.0.1:4173', maybeOpts = {}) {
  const baseOrigin = typeof baseOriginOrOpts === 'string' ? baseOriginOrOpts : 'http://127.0.0.1:4173';
  const opts = typeof baseOriginOrOpts === 'object' && baseOriginOrOpts !== null ? baseOriginOrOpts : (maybeOpts || {});
  const tracker = {
    offline: false,
    allowCalculator: Boolean(opts.allowCalculator),
    studentState: {
      id: '44444444-4444-4444-8444-444444444444',
      full_name: opts.studentName || 'يوسف محمد علي',
      student_phone: '01012345678',
      grade_level: opts.studentGrade || '1s',
      gender: opts.studentGender === 'female' ? 'female' : 'male',
      dream_id: opts.studentDreamId || 'doctor',
      avatar_mode: opts.studentAvatarMode === 'icon' ? 'icon' : 'initials',
      avatar_icon: opts.studentAvatarIcon || '🩺',
      avatar_bg_id: opts.studentAvatarBgId || 'navy',
      hide_from_honor_board: Boolean(opts.hideFromHonorBoard),
      onboarding_completed_at: Object.prototype.hasOwnProperty.call(opts, 'onboardingCompletedAt')
        ? opts.onboardingCompletedAt
        : '2026-12-27T10:00:00.000Z'
    },
    authCalls: [],
    syncCalls: [],
    uploadUrlCalls: [],
    uploadedPhotos: [],
    submitCalls: [],
    dashboardCalls: []
  };

  await page.route('https://vwllrylmwvazedvyakfz.supabase.co/functions/v1/**', async (route) => {
    if (tracker.offline) {
      await route.abort('internetdisconnected');
      return;
    }
    const url = route.request().url();
    const bodyText = route.request().postData() || '{}';
    let payload = {};
    try {
      payload = JSON.parse(bodyText);
    } catch (_e) {
      payload = {};
    }

    if (url.endsWith('/student-auth-start')) {
      if (payload.action === 'exam_meta') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            exam: {
              id: MOCK_EXAM_ID,
              title: 'امتحان تجريبي — اختبارات الفوضى والموبايل',
              grade_level: '1s',
              duration_minutes: 60,
              max_cheat_exits: 3,
              question_count: MOCK_QUESTIONS.length
            }
          })
        });
        return;
      }
      tracker.authCalls.push(payload);
      const nowMs = Date.now();
      const deadlineIso = new Date(nowMs + 60 * 60 * 1000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          server_now: new Date(nowMs).toISOString(),
          student: {
            id: '44444444-4444-4444-8444-444444444444',
            full_name: payload.full_name || 'يوسف محمد علي',
            student_phone: payload.student_phone || '01012345678',
            grade_level: payload.grade_level || '1s'
          },
          exam: {
            id: MOCK_EXAM_ID,
            title: 'امتحان تجريبي — اختبارات الفوضى والموبايل',
            duration_minutes: 60,
            max_cheat_exits: 3,
            allow_calculator: Boolean(tracker.allowCalculator)
          },
          attempt: {
            id: MOCK_ATTEMPT_ID,
            status: 'in_progress',
            session_token: 'mock-session-token-123',
            effective_deadline: deadlineIso,
            cheat_exit_count: 0
          },
          questions: MOCK_QUESTIONS,
          saved_answers: []
        })
      });
      return;
    }

    if (url.endsWith('/student-sync')) {
      if (payload.action === 'upload_url') {
        tracker.uploadUrlCalls.push(payload);
        const qid = payload.question_id || MOCK_Q2_ID;
        const uniquePath = `${MOCK_EXAM_ID}/${MOCK_ATTEMPT_ID}/${qid}.jpg`;
        const uniqueKey = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${uniquePath}`;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            signedUrl: `${baseOrigin}/__mock_upload__/${uniqueKey}`,
            path: uniquePath
          })
        });
        return;
      }
      tracker.syncCalls.push(payload);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          server_now: new Date().toISOString(),
          cheat_exit_count: 0,
          max_cheat_exits: 3,
          allow_calculator: Boolean(tracker.allowCalculator),
          force_submit: false
        })
      });
      return;
    }

    if (url.endsWith('/student-submit-grade')) {
      tracker.submitCalls.push(payload);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true })
      });
      return;
    }

    if (url.endsWith('/student-dashboard')) {
      tracker.dashboardCalls.push(payload);
      if (payload.action === 'update_profile') {
        const patch = payload.profile && typeof payload.profile === 'object' ? payload.profile : payload;
        if (patch.gender === 'male' || patch.gender === 'female') tracker.studentState.gender = patch.gender;
        if (typeof patch.dream_id === 'string' && patch.dream_id) tracker.studentState.dream_id = patch.dream_id;
        if (patch.avatar_mode === 'initials' || patch.avatar_mode === 'icon') tracker.studentState.avatar_mode = patch.avatar_mode;
        if (typeof patch.avatar_icon === 'string' && patch.avatar_icon) tracker.studentState.avatar_icon = patch.avatar_icon;
        if (typeof patch.avatar_bg_id === 'string' && patch.avatar_bg_id) tracker.studentState.avatar_bg_id = patch.avatar_bg_id;
        if (typeof patch.hide_from_honor_board === 'boolean') tracker.studentState.hide_from_honor_board = patch.hide_from_honor_board;
        if (payload.complete_onboarding === true) {
          tracker.studentState.onboarding_completed_at = new Date().toISOString();
        }
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          server_now: new Date().toISOString(),
          student: Object.assign({}, tracker.studentState),
          available_exams: [
            {
              id: MOCK_EXAM_ID,
              title: 'امتحان تجريبي — متاح الآن',
              grade_level: tracker.studentState.grade_level,
              duration_minutes: 60,
              short_code: 'demo',
              close_at: new Date(Date.now() + 86400000).toISOString()
            }
          ],
          attempts: [
            {
              attempt_id: MOCK_ATTEMPT_ID,
              status: 'confirmed',
              started_at: new Date(Date.now() - 3600000).toISOString(),
              total_score: 5,
              max_total_score: 6,
              model_answers_unlocked: true,
              exam: {
                id: MOCK_EXAM_ID,
                title: 'امتحان سابق — الهندسة والجبر',
                grade_level: '1s',
                short_code: 'demo',
                close_at: new Date(Date.now() - 600000).toISOString()
              },
              items: [
                {
                  order_index: 1,
                  question_type: 'mcq',
                  prompt_text: 'أوجد قيمة س: ٢س + ٣ = ١١',
                  selected_choice: '٤',
                  correct_answer: '٤',
                  reference_steps: '[law] ٢س = ١١ − ٣ = ٨ [/law]\nالخطوة ١: س = ٤',
                  earned_score: 1,
                  max_points: 1,
                  outcome: 'correct'
                }
              ]
            }
          ]
        })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true })
    });
  });

  page.on('response', async (res) => {
    const resUrl = res.url();
    if (res.status() === 200 && resUrl.includes('/__mock_upload__/')) {
      try {
        const meta = await res.json();
        tracker.uploadedPhotos.push({
          url: resUrl,
          key: meta.key || '',
          size: typeof meta.size === 'number' ? meta.size : 0,
          isJpeg: Boolean(meta.isJpeg)
        });
      } catch (_e) {
        tracker.uploadedPhotos.push({ url: resUrl, key: '', size: 0, isJpeg: false });
      }
    }
  });

  await page.route(`${baseOrigin}/__mock_upload__/**`, async (route) => {
    if (tracker.offline) {
      await route.abort('internetdisconnected');
      return;
    }
    await route.continue();
  });

  return tracker;
}

export async function startMockExam(page, { inAppContinue = false } = {}) {
  await page.goto(`/exam.html?exam=${MOCK_EXAM_ID}`, { waitUntil: 'domcontentloaded' });
  await page.fill('#inp-name', 'يوسف محمد علي');
  await page.selectOption('#inp-grade', '1s');
  await page.fill('#inp-phone', '01012345678');
  await page.fill('#inp-guardian', '01098765432');
  await page.fill('#inp-reg-pin', '4321');
  await page.fill('#inp-reg-pin2', '4321');
  await page.click('#btn-start');

  if (inAppContinue) {
    await expect(page.locator('#inapp-confirm-box')).toBeVisible();
    await page.click('#btn-continue-inapp');
  }

  await expect(page.locator('#screen-gate')).toBeVisible();
  const gateChecks = page.locator('#screen-gate .rule-chk');
  const gateCount = await gateChecks.count();
  for (let i = 0; i < gateCount; i++) {
    await gateChecks.nth(i).check();
  }
  await expect(page.locator('#btn-gate-start')).toBeEnabled({ timeout: 8000 });
  await page.click('#btn-gate-start');

  await expect(page.locator('#screen-exam')).toBeVisible();
  await expect(page.locator('#q-canvas')).toBeVisible();
}
