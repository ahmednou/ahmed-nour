import { test, expect } from '@playwright/test';
import {
  attachPageMonitors,
  assertNoBrokenImages,
  assertNoHorizontalOverflow,
  installExamMocks
} from './helpers/mock-exam.mjs';

test.describe('Student Onboarding & Profile Personalization (Option A)', () => {
  test('first visit (female 3s): gender above preview, dreams only, zero scroll jump, 2 feminine cards, 991 ES shown, lessons wall locked', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page, {
      studentName: 'سارة أحمد علي',
      studentGrade: '3s',
      onboardingCompletedAt: null
    });

    await page.goto('/student.html', { waitUntil: 'load' });
    await page.fill('#dash-phone', '01012345678');
    await page.fill('#dash-pin', '4321');
    await page.click('#btn-dash-login');

    const backdrop = page.locator('#stu-onboarding-backdrop');
    await expect(backdrop).toBeVisible();
    await expect(page.locator('#ob-step-pill')).toContainText('1');
    await expect(page.locator('#ob-step-pill')).toContainText('3');

    // Gender buttons sit ABOVE the live preview
    const genderBox = await page.locator('#ob-gender-group').boundingBox();
    const previewBox = await page.locator('#ob-live-preview').boundingBox();
    expect(genderBox).toBeTruthy();
    expect(previewBox).toBeTruthy();
    expect(genderBox.y).toBeLessThan(previewBox.y);

    // Step 1 shows ONLY gender + preview + 9 dreams (no icon grid, no swatches)
    await expect(backdrop.locator('[data-ob-dr]')).toHaveCount(9);
    await expect(backdrop.locator('[data-mode="icon"]')).toHaveCount(0);
    await expect(backdrop.locator('.swatch-btn')).toHaveCount(0);

    await assertNoHorizontalOverflow(page, 'onboarding step 1');

    // Pick female
    await page.click('[data-ob-gender="female"]');
    await expect(page.locator('#ob-live-preview')).toContainText('دكتورة المستقبل');

    // Scroll inside .ob-card and pick a dream near the bottom -> scrollTop must NOT reset to 0
    const card = page.locator('#stu-onboarding-backdrop .ob-card');
    await card.evaluate((el) => {
      el.scrollTop = Math.min(240, Math.max(0, el.scrollHeight - el.clientHeight));
    });
    const scrollBefore = await card.evaluate((el) => el.scrollTop);
    await page.click('[data-ob-dr="maker"]');
    const scrollAfter = await card.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThanOrEqual(4);
    await expect(page.locator('#ob-live-preview')).toContainText('صانعة المستقبل');

    // Step 2: exam & results (feminine copy)
    await page.click('#ob-next-btn');
    await expect(page.locator('#ob-step-pill')).toContainText('2');
    const step2Text = await card.innerText();
    expect(step2Text).toContain('ابقي');
    expect(step2Text).toContain('افتحي');
    expect(step2Text).not.toContain('ابقَ');
    await assertNoHorizontalOverflow(page, 'onboarding step 2');

    // Step 3: XP & tools (3s includes 991 ES + locked lessons wall)
    await page.click('#ob-next-btn');
    await expect(page.locator('#ob-step-pill')).toContainText('3');
    const step3Text = await card.innerText();
    expect(step3Text).toContain('991 ES');
    expect(step3Text).toContain('الدروس التفاعلية');
    expect(step3Text).toContain('قيد التجهيز');
    await assertNoHorizontalOverflow(page, 'onboarding step 3');

    // Finish saves gender + dream + complete_onboarding in ONE request
    await page.click('#ob-next-btn');
    await expect(backdrop).toBeHidden();
    const updateCalls = tracker.dashboardCalls.filter((c) => c.action === 'update_profile');
    expect(updateCalls.length).toBe(1);
    expect(updateCalls[0].complete_onboarding).toBe(true);
    expect(updateCalls[0].profile.gender).toBe('female');
    expect(updateCalls[0].profile.dream_id).toBe('maker');

    // Senior grade shows 991 ES calc button + locked lessons wall button
    await expect(page.locator('#btn-stu-calc')).toBeVisible();
    await expect(page.locator('#btn-stu-lessons-wall')).toBeVisible();
    await page.click('#btn-stu-lessons-wall');
    await expect(page.locator('#stu-lessons-wall-notice')).toBeVisible();
    expect(page.url()).toContain('/student.html');

    await assertNoBrokenImages(page);
    await assertNoHorizontalOverflow(page, 'student-dash post-onboarding');
    monitors.assertClean();
  });

  test('skip saves female gender (5p), hides 991 ES calculator, and replay button reopens tour in feminine Arabic', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    const tracker = await installExamMocks(page, {
      studentName: 'مريم حسن محمود',
      studentGrade: '5p',
      onboardingCompletedAt: null
    });

    await page.goto('/student.html', { waitUntil: 'load' });
    await page.fill('#dash-phone', '01012345678');
    await page.fill('#dash-pin', '4321');
    await page.click('#btn-dash-login');

    const backdrop = page.locator('#stu-onboarding-backdrop');
    await expect(backdrop).toBeVisible();

    await page.click('[data-ob-gender="female"]');
    await page.click('#ob-skip-btn');
    await expect(backdrop).toBeHidden();

    const updateCalls = tracker.dashboardCalls.filter((c) => c.action === 'update_profile');
    expect(updateCalls.length).toBe(1);
    expect(updateCalls[0].complete_onboarding).toBe(true);
    expect(updateCalls[0].profile.gender).toBe('female');

    // Hero card uses feminine phrasing & 5p hides secondary 991 ES calculator
    await expect(page.locator('#dash-profile-card')).toContainText('مبتدئة');
    await expect(page.locator('#btn-stu-calc')).toHaveCount(0);
    await expect(page.locator('#btn-stu-lessons-wall')).toBeVisible();

    // Replay button reopens onboarding tour without 991 ES bullet
    await page.click('#btn-open-tour');
    await expect(backdrop).toBeVisible();
    await page.click('#ob-next-btn');
    await page.click('#ob-next-btn');
    const step3Text = await page.locator('#stu-onboarding-backdrop .ob-card').innerText();
    expect(step3Text).not.toContain('991 ES');
    expect(step3Text).toContain('الدروس التفاعلية');
    expect(step3Text).toContain('يمكنكِ');

    monitors.assertClean();
  });

  test('live-test regressions: ratio colon preserved, wide template box, calc copy confirmation, and honor board 0 XP message', async ({ page }) => {
    const monitors = attachPageMonitors(page);
    await installExamMocks(page, {
      studentName: 'أحمد علي محمد',
      studentGrade: '1s',
      onboardingCompletedAt: '2026-12-27T10:00:00.000Z'
    });

    // 1. Ratio colon preserved & .template-box min width >= 96px on Q2
    await page.goto('/exam.html?exam=11111111-1111-4111-8111-111111111111', { waitUntil: 'domcontentloaded' });
    await page.fill('#inp-name', 'أحمد علي محمد');
    await page.selectOption('#inp-grade', '1s');
    await page.fill('#inp-phone', '01012345678');
    await page.fill('#inp-guardian', '01098765432');
    await page.fill('#inp-reg-pin', '4321');
    await page.fill('#inp-reg-pin2', '4321');
    await page.click('#btn-start');
    await expect(page.locator('#screen-gate')).toBeVisible();
    const checks = page.locator('#screen-gate .rule-chk');
    for (let i = 0; i < await checks.count(); i++) await checks.nth(i).check();
    await expect(page.locator('#btn-gate-start')).toBeEnabled({ timeout: 8000 });
    await page.click('#btn-gate-start');
    await page.click('#btn-next');
    const tplInput = page.locator('.template-box').first();
    await expect(tplInput).toBeVisible();
    const tplBox = await tplInput.boundingBox();
    expect(tplBox && tplBox.width).toBeGreaterThanOrEqual(96);
    await tplInput.fill('٣:٤');
    await expect(tplInput).toHaveValue('٣:٤');

    // 2. Calculator copy button shows confirmation after 18×8=
    await page.goto('/calc.html', { waitUntil: 'load' });
    await page.click('[data-key="1"]');
    await page.click('[data-key="8"]');
    await page.click('[data-key="mul"]');
    await page.click('[data-key="8"]');
    await page.click('[data-key="eq"]');
    await page.click('[data-action="copy"]');
    await expect(page.locator('[data-action="copy"]')).toContainText(/تم النسخ|تعذر النسخ/);

    // 3. Honor board with peer rows where student is NOT in board must NOT claim "أنت ضمن أوائل الصف"
    await page.route('https://vwllrylmwvazedvyakfz.supabase.co/functions/v1/student-dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          server_now: new Date().toISOString(),
          student: {
            id: 'stu-zero-xp',
            full_name: 'أحمد علي محمد',
            student_phone: '01012345678',
            grade_level: '1s',
            gender: 'male',
            dream_id: 'doctor',
            avatar_mode: 'initials',
            avatar_icon: '🩺',
            avatar_bg_id: 'navy',
            hide_from_honor_board: false,
            onboarding_completed_at: '2026-12-27T10:00:00.000Z'
          },
          available_exams: [],
          attempts: [],
          honor_board: [
            {
              display_name: 'سارة أ.',
              gender: 'female',
              dream_id: 'doctor',
              avatar_mode: 'icon',
              avatar_icon: '🩺',
              avatar_bg_id: 'emerald',
              xp: 180,
              lifetime_xp: 180,
              streak: 2,
              is_me: false
            }
          ]
        })
      });
    });
    await page.goto('/student.html', { waitUntil: 'load' });
    await expect(page.locator('#dash-home')).toBeVisible();
    await page.click('[data-stu-tab="honor"]');
    const honorText = await page.locator('#dash-honor-wrap').innerText();
    expect(honorText).not.toContain('أنت ضمن أوائل الصف');
    expect(honorText).toContain('أكمل امتحاناتك بدون خروج');

    monitors.assertClean();
  });
});
