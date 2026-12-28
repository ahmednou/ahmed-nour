import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeEgyptPhone,
  computeEffectiveDeadline,
  isWithinAvailabilityWindow,
  partitionGradingBatches,
  validateSubmissionReadiness,
  getQuestionMissingReasonAr,
  formatDurationAr,
  escapeHtml,
  parseGeminiJson,
  validateStudentPin,
  tokenizeKeepMathChunks,
  parseVectorRuns,
  stripVectorMarkup,
  splitCanvasParagraphs,
  shouldCountTabExit,
  shouldCountLeaveEvent,
  mergeAnswerWithDraft,
  validateFullNameAr,
  formatPointsAr,
  sanitizeMathInput,
  isEquationTemplatePart,
  sanitizeEquationInput,
  normalizeMathInput,
  parseFractionChoice,
  isArabicMathChoice,
  splitInlineFractions,
  isValidAttemptPhotoPath,
  isolateCanvasMathText,
  isInAppBrowser,
  buildChromeIntentUrl,
  gradeMcqChoice,
  filterReviewAnswers,
  buildHalfPointSteps,
  computeAttemptTotalScore,
  findNextUnconfirmedAttemptId,
  classifyAnswerOutcome,
  buildQuickScoreOptions,
  isModelAnswerUnlocked,
  computeOutputImageSize,
  rotateCropRect90CW,
  isAnswerSolved,
  filterQuestionsUnified,
  maskApiKey,
  getPacificDayKey,
  validateApiKeyFormInput,
  normalizeExamShortCode,
  parseExamLinkParams,
  normalizeArabicName,
  classifyAttemptLifecycle,
  detectLoginIdentifierKind,
  parseSupRuns,
  parseMathTokens,
  parseCanvasLineSegments,
  hasCanvasRichMath,
  needsSegmentedCanvasDraw,
  findFirstUngradedIndex,
  formatAttemptEventAr,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove,
  generateIdempotencyKey,
  computeAttemptDurationSeconds,
  summarizeAttemptQuestionOutcomes,
  buildWhatsAppPhoneUrl,
  buildWhatsAppExamReport,
  isFrameMostlyBlack,
  normalizeRotationDeg,
  computeRotatedBoxSize,
  normalizeMaxCheatExits,
  shouldAutoSubmitForCheating,
  isLikelySplitScreen,
  RANKS,
  DREAMS,
  AVATAR_ICONS,
  AVATAR_BGS,
  getGenderedLabel,
  getRankInfo,
  formatHonorDisplayName,
  getStudentInitials,
  computeAttemptXp,
  computeStudentGamification,
  sanitizeStudentProfilePatch,
  classifyExamScheduleStatus,
  buildMonthGridCells,
  buildExamCalendarMarkers,
  listMonthScheduledExams,
  evaluateExamWindow,
  validateStudentPhones,
  selectCommandCenterExams,
  shouldTriggerCardSwipe,
  validatePortalLoginInput,
  buildSubmitConfirmMessageAr,
  computeRetryDelayMs,
  fetchWithRetry,
  isSeniorGrade,
  shouldShowStudentOnboarding,
  getOnboardingTourSteps,
  formatCountdownAr,
  buildDoneScreenCopy
} from '../assets/core/exam-core.js';
import {
  renderMathInlineHtml,
  renderModelAnswerBlocksHtml
} from '../assets/core/math-html.js';
import { EGYPT_GRADES, getGradeLabel } from '../assets/core/grades.js';

test('normalizeEgyptPhone handles Arabic digits, spaces, +20, 0020, and rejects invalid', () => {
  assert.equal(normalizeEgyptPhone('٠١٠١٢٣٤٥٦٧٨'), '01012345678');
  assert.equal(normalizeEgyptPhone(' +20 11-2345-6789 '), '01123456789');
  assert.equal(normalizeEgyptPhone('00201298765432'), '01298765432');
  assert.equal(normalizeEgyptPhone('01555555555'), '01555555555');
  assert.equal(normalizeEgyptPhone('12345'), null);
  assert.equal(normalizeEgyptPhone('01912345678'), null);
});

test('computeEffectiveDeadline respects min(started_at + duration, window_close)', () => {
  const start = '2026-12-15T12:50:00.000Z';
  const close = '2026-12-15T13:00:00.000Z';
  assert.equal(computeEffectiveDeadline(start, 30, close), close);

  const earlyStart = '2026-12-15T10:00:00.000Z';
  assert.equal(computeEffectiveDeadline(earlyStart, 30, close), '2026-12-15T10:30:00.000Z');
});

test('isWithinAvailabilityWindow checks inclusive start and exclusive close', () => {
  const openAt = '2026-12-15T01:00:00.000Z';
  const closeAt = '2026-12-15T13:00:00.000Z';
  assert.equal(isWithinAvailabilityWindow(openAt, openAt, closeAt), true);
  assert.equal(isWithinAvailabilityWindow('2026-12-15T07:00:00.000Z', openAt, closeAt), true);
  assert.equal(isWithinAvailabilityWindow(closeAt, openAt, closeAt), false);
  assert.equal(isWithinAvailabilityWindow('2026-12-15T00:59:59.000Z', openAt, closeAt), false);
});

test('partitionGradingBatches sends <=6 photos in 1 batch, 7-12 in 2, >12 in 3 max', () => {
  const mk = (n, withPhoto = true) =>
    Array.from({ length: n }, (_, i) => ({ question_id: `q${i + 1}`, has_photo: withPhoto }));

  assert.equal(partitionGradingBatches(mk(6, true), 3).length, 1);
  assert.equal(partitionGradingBatches(mk(7, true), 3).length, 2);
  assert.equal(partitionGradingBatches(mk(12, true), 3).length, 2);

  const big = partitionGradingBatches(mk(20, true), 3);
  assert.equal(big.length, 3);
  assert.equal(big.reduce((s, b) => s + b.length, 0), 20);

  const mixed = [...mk(10, false), ...mk(3, true)];
  assert.equal(partitionGradingBatches(mixed, 3).length, 1);
});

test('validateSubmissionReadiness enforces MCQ, template boxes, and required photos', () => {
  const qs = [
    { id: 'q1', question_type: 'mcq', require_photo: false },
    {
      id: 'q2',
      question_type: 'written_steps',
      require_photo: true,
      answer_template: [{ type: 'text', val: 'س = ' }, { type: 'box', id: 'b1' }]
    }
  ];

  const bad = validateSubmissionReadiness(qs, {
    q1: { selected_choice: 'أ' },
    q2: { template_values: { b1: '' }, photo_path: '' }
  });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.missing.map((m) => m.questionId), ['q2']);

  const good = validateSubmissionReadiness(qs, {
    q1: { selected_choice: 'أ' },
    q2: { template_values: { b1: '4' }, photo_path: 'exam/att/q2.jpg' }
  });
  assert.equal(good.ok, true);
  assert.equal(good.missing.length, 0);

  assert.equal(
    getQuestionMissingReasonAr(qs[1], { template_values: { b1: '4' }, photo_path: '' }),
    'متبقي: تصوير خطوات الحل'
  );
  assert.equal(
    getQuestionMissingReasonAr(qs[1], { template_values: { b1: '4' }, photo_path: 'exam/att/q2.jpg' }),
    ''
  );
});

test('formatDurationAr formats seconds and minutes cleanly in Arabic', () => {
  assert.equal(formatDurationAr(0), '0 ث');
  assert.equal(formatDurationAr(45), '45 ث');
  assert.equal(formatDurationAr(195), '3 د 15 ث');
});

test('escapeHtml escapes HTML special characters safely', () => {
  assert.equal(
    escapeHtml(`<script>"alert('x' & 1)"</script>`),
    '&lt;script&gt;&quot;alert(&#39;x&#39; &amp; 1)&quot;&lt;/script&gt;'
  );
  assert.equal(escapeHtml(null), '');
});

test('parseGeminiJson parses plain JSON, fenced JSON, and handles malformed output', () => {
  assert.deepEqual(parseGeminiJson('{"results":[{"question_id":"q1","score":2}]}'), {
    results: [{ question_id: 'q1', score: 2 }]
  });
  assert.deepEqual(parseGeminiJson('```json\n{"results":[{"question_id":"q2","score":4}]}\n```'), {
    results: [{ question_id: 'q2', score: 4 }]
  });
  assert.deepEqual(parseGeminiJson('not valid json'), { results: [] });
});

test('validateStudentPin converts Arabic digits, checks 4-6 digits, and checks confirmation', () => {
  assert.deepEqual(validateStudentPin('١٢٣٤', '1234'), { ok: true, pin: '1234', error: '' });
  assert.equal(validateStudentPin('123', '123').ok, false);
  assert.equal(validateStudentPin('1234567', '1234567').ok, false);
  assert.equal(validateStudentPin('12ab', '12ab').ok, false);
  assert.equal(validateStudentPin('1234', '5678').ok, false);
  assert.deepEqual(validateStudentPin('567890'), { ok: true, pin: '567890', error: '' });
});

test('tokenizeKeepMathChunks keeps math equations unbroken and attaches commas to preceding chunk', () => {
  const tokens = tokenizeKeepMathChunks('ابحث إشارة الدالة د(س) = ١٢ − ٥س − ٢س² موضحاً ذلك');
  assert.ok(tokens.includes('د(س) = ١٢ − ٥س − ٢س²'));
  assert.ok(!tokens.includes('='));

  const tokens2 = tokenizeKeepMathChunks('إذا كان أ ب = ١٠ سم ، ب د = ٤ سم');
  assert.ok(tokens2.includes('أ ب = ١٠ سم ،'));
  assert.ok(tokens2.includes('ب د = ٤ سم'));
  assert.ok(!tokens2.includes('،'));

  const tokens3 = tokenizeKeepMathChunks('ب د ∩ جـ هـ = {أ} ، أ د = س');
  assert.ok(tokens3.includes('ب د ∩ جـ هـ = {أ} ،'));

  const tupleTokens = tokenizeKeepMathChunks('على المستوى [v:ر] · ( ١ ، ٢ ، −١ ) = ٢ يساوي');
  assert.ok(tupleTokens.includes('[v:ر] · ( ١ ، ٢ ، −١ ) = ٢'));
  assert.deepEqual(stripVectorMarkup('[v:ن] = ( ٢ ، −٣ ، ٤ )'), 'ن = ( ٢ ، −٣ ، ٤ )');
  assert.deepEqual(parseVectorRuns('المتجه [v:أ ب] يوازي [v:ن]'), [
    { type: 'text', val: 'المتجه ' },
    { type: 'vec', val: 'أ ب' },
    { type: 'text', val: ' يوازي ' },
    { type: 'vec', val: 'ن' }
  ]);
  assert.deepEqual(splitCanvasParagraphs('أول\r\nثاني\nثالث'), ['أول', 'ثاني', 'ثالث']);
});

test('shouldCountTabExit ignores brief blips under threshold and flags >= 1.5s', () => {
  assert.equal(shouldCountTabExit(0), false);
  assert.equal(shouldCountTabExit(1499), false);
  assert.equal(shouldCountTabExit(1500), true);
  assert.equal(shouldCountTabExit(8000), true);
  assert.equal(shouldCountLeaveEvent(14999, { usedPicker: true }), false);
  assert.equal(shouldCountLeaveEvent(15000, { usedPicker: true }), true);
  assert.equal(shouldCountLeaveEvent(1500, { usedPicker: false }), true);
});

test('mergeAnswerWithDraft prefers dirty local edits over already-synced server answers', () => {
  const dirtyRes = mergeAnswerWithDraft(
    { selected_choice: 'أ', template_values: { b1: '1' } },
    { selected_choice: 'ب', template_values: { b1: '9' }, dirty: true }
  );
  assert.equal(dirtyRes.selected_choice, 'ب');
  assert.equal(dirtyRes.template_values.b1, '9');
  assert.equal(dirtyRes.needsSync, true);

  const cleanRes = mergeAnswerWithDraft(
    { selected_choice: 'أ', template_values: { b1: '1' } },
    { selected_choice: 'ب', template_values: { b1: '9' }, dirty: false }
  );
  assert.equal(cleanRes.selected_choice, 'أ');
  assert.equal(cleanRes.template_values.b1, '1');
  assert.equal(cleanRes.needsSync, false);
});

test('validateFullNameAr requires at least 3 Arabic/text words', () => {
  assert.equal(validateFullNameAr('احمد محمد'), false);
  assert.equal(validateFullNameAr('ا ب ج'), false);
  assert.equal(validateFullNameAr('11 22 33'), false);
  assert.equal(validateFullNameAr('@@ ## $$'), false);
  assert.equal(validateFullNameAr('أحمد 123 علي'), false);
  assert.equal(validateFullNameAr('اـ بـ جـ'), false);
  assert.equal(validateFullNameAr('يوسف محمد علي'), true);
  assert.equal(validateFullNameAr('  مريم   خالد   حسن  '), true);
});

test('formatPointsAr formats singular, dual, and plural points in Arabic', () => {
  assert.equal(formatPointsAr(1), 'درجة واحدة');
  assert.equal(formatPointsAr(2), 'درجتان');
  assert.equal(formatPointsAr(3), '3 درجات');
});

test('sanitizeMathInput strips Latin/Arabic letters while keeping numbers, signs, decimal, slash, root, pi', () => {
  assert.equal(sanitizeMathInput('abc-12.5/2'), '-12.5/2');
  assert.equal(sanitizeMathInput('س −١٠٫٥ + √٣ / π'), '−١٠٫٥√٣/π');
  assert.equal(normalizeMathInput('−١٠٫٥/√٣'), '-10.5/√3');
});

test('parseFractionChoice detects slash fractions cleanly and ignores non-fractions', () => {
  assert.deepEqual(parseFractionChoice('١ / ٤'), { num: '١', den: '٤' });
  assert.deepEqual(parseFractionChoice('٥π / ١٢'), { num: '٥π', den: '١٢' });
  assert.equal(parseFractionChoice(']-∞ , 3['), null);
  assert.equal(parseFractionChoice('٤٥°'), null);
});

test('isArabicMathChoice and splitInlineFractions keep Arabic math choices RTL with stacked inline fractions', () => {
  assert.equal(isArabicMathChoice('(−٣/٥ ، ٠ ، ٤/٥)'), true);
  assert.equal(isArabicMathChoice('−١٩س + ٦ص + ٤ع'), true);
  assert.equal(isArabicMathChoice('٧ أو −٢١/٥'), true);
  assert.equal(isArabicMathChoice(']-∞ , 3['), false);
  assert.equal(isArabicMathChoice('−√٣٠/٦'), false);
  assert.deepEqual(splitInlineFractions('(−٣/٥ ، ٠ ، −٤/٥)'), [
    { type: 'text', val: '(−' },
    { type: 'frac', num: '٣', den: '٥' },
    { type: 'text', val: ' ، ٠ ، −' },
    { type: 'frac', num: '٤', den: '٥' },
    { type: 'text', val: ')' }
  ]);
});

test('EGYPT_GRADES covers all 9 grades from 4p (٤ب) to 3s (٣ث)', () => {
  assert.equal(EGYPT_GRADES.length, 9);
  assert.equal(EGYPT_GRADES[0].short, '٤ب');
  assert.equal(EGYPT_GRADES[8].short, '٣ث');
  assert.equal(getGradeLabel('1s'), 'الصف الأول الثانوي');
  assert.equal(getGradeLabel('٤ب'), 'الصف الرابع الابتدائي');
});

test('isValidAttemptPhotoPath accepts only scoped exam/attempt/question.jpg paths', () => {
  const eid = 'd6449d1a-97e0-4696-aaac-57898a7a739b';
  const aid = '11111111-2222-3333-4444-555555555555';
  const qid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const otherAid = '99999999-2222-3333-4444-555555555555';

  assert.equal(isValidAttemptPhotoPath(`${eid}/${aid}/${qid}.jpg`, eid, aid), true);
  assert.equal(isValidAttemptPhotoPath(`${eid}/${otherAid}/${qid}.jpg`, eid, aid), false);
  assert.equal(isValidAttemptPhotoPath(`${eid}/${aid}/../${qid}.jpg`, eid, aid), false);
  assert.equal(isValidAttemptPhotoPath(`${eid}/${aid}/${qid}.png`, eid, aid), false);
  assert.equal(isValidAttemptPhotoPath('', eid, aid), false);
});

test('isolateCanvasMathText isolates full inline fractions and standalone radicals with LRO without double-wrapping', () => {
  assert.equal(isolateCanvasMathText('قياس الزاوية = π / ٣'), 'قياس الزاوية = \u202Dπ / ٣\u202C');
  assert.equal(isolateCanvasMathText('ظا هـ = ١ / √٣'), 'ظا هـ = \u202D١ / √٣\u202C');
  assert.equal(isolateCanvasMathText('الزاوية = ٢π / ٥'), 'الزاوية = \u202D٢π / ٥\u202C');
  assert.equal(isolateCanvasMathText('الوتر = √١٢ سم'), 'الوتر = \u202D√١٢\u202C سم');
});

test('isInAppBrowser detects WebViews and android-app referrers while allowing standard Chrome', () => {
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'),
    true
  );
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 [FBAN/EMA;FBAV/390.0]'),
    true
  );
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36', 'android-app://com.whatsapp/'),
    true
  );
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 WhatsApp/2.24.1', ''),
    true
  );
  assert.equal(
    isInAppBrowser('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36', ''),
    false
  );
  assert.equal(
    buildChromeIntentUrl('https://ahmednou.github.io/ahmed-nour/exam.html?exam=123'),
    'intent://ahmednou.github.io/ahmed-nour/exam.html?exam=123#Intent;scheme=https;package=com.android.chrome;end'
  );
  assert.equal(buildChromeIntentUrl('javascript:alert(1)'), '');
});

test('gradeMcqChoice matches normalized Arabic/ASCII digits and whitespace deterministically', () => {
  assert.equal(gradeMcqChoice(']-∞ , 3[', ']-∞ , ٣[', 1), 1);
  assert.equal(gradeMcqChoice('١ / ٩', '١/٩', 1), 1);
  assert.equal(gradeMcqChoice('٣ / ٢', '٢ / ٥', 1), 0);
  assert.equal(gradeMcqChoice('', '٢', 1), 0);
});

test('filterReviewAnswers defaults to flagged or written/photo and supports all', () => {
  const answers = [
    { id: '1', question_type: 'mcq', ai_uncertain: false, photo_path: null },
    { id: '2', question_type: 'mcq', ai_uncertain: true, photo_path: null },
    { id: '3', question_type: 'written_steps', ai_uncertain: false, photo_path: 'p/3.jpg' },
    { id: '4', question_type: 'mcq_with_steps', ai_uncertain: false, photo_path: null }
  ];
  assert.deepEqual(filterReviewAnswers(answers, 'flagged_or_written').map((a) => a.id), ['2', '3', '4']);
  assert.deepEqual(filterReviewAnswers(answers, 'all').map((a) => a.id), ['1', '2', '3', '4']);
  assert.deepEqual(filterReviewAnswers([], 'flagged_or_written'), []);
});

test('buildHalfPointSteps generates clean 0.5 increments and handles edge maxPoints', () => {
  assert.deepEqual(buildHalfPointSteps(2), [0, 0.5, 1, 1.5, 2]);
  assert.deepEqual(buildHalfPointSteps(1.5), [0, 0.5, 1, 1.5]);
  assert.deepEqual(buildHalfPointSteps(0), [0]);
  assert.deepEqual(buildHalfPointSteps(-1), [0]);
  assert.deepEqual(buildHalfPointSteps(12), []);
});

test('computeAttemptTotalScore sums teacher_score falling back to ai_score across all answers', () => {
  const answers = [
    { teacher_score: 1.5, ai_score: 1 },
    { teacher_score: null, ai_score: 2 },
    { teacher_score: undefined, ai_score: null }
  ];
  assert.equal(computeAttemptTotalScore(answers), 3.5);
  assert.equal(computeAttemptTotalScore([]), 0);
});

test('findNextUnconfirmedAttemptId picks next unconfirmed attempt wrapping around', () => {
  const attempts = [
    { id: 'a1', status: 'confirmed' },
    { id: 'a2', status: 'awaiting_teacher' },
    { id: 'a3', status: 'confirmed' },
    { id: 'a4', status: 'awaiting_teacher' }
  ];
  assert.equal(findNextUnconfirmedAttemptId(attempts, 'a2'), 'a4');
  assert.equal(findNextUnconfirmedAttemptId(attempts, 'a4'), 'a2');
  assert.equal(findNextUnconfirmedAttemptId([{ id: 'a1', status: 'confirmed' }], 'a1'), null);
});

test('classifyAnswerOutcome distinguishes correct, partial, and wrong cleanly', () => {
  assert.equal(classifyAnswerOutcome(3, 3), 'correct');
  assert.equal(classifyAnswerOutcome(1.5, 3), 'partial');
  assert.equal(classifyAnswerOutcome(0, 3), 'wrong');
  assert.equal(classifyAnswerOutcome(0, 0), 'wrong');
});

test('buildQuickScoreOptions returns full, clean 0.5-rounded half, and zero', () => {
  assert.deepEqual(buildQuickScoreOptions(3), { full: 3, half: 1.5, zero: 0 });
  assert.deepEqual(buildQuickScoreOptions(2), { full: 2, half: 1, zero: 0 });
  assert.deepEqual(buildQuickScoreOptions(1), { full: 1, half: 0.5, zero: 0 });
  assert.deepEqual(buildQuickScoreOptions(0), { full: 0, half: 0, zero: 0 });
});

test('isModelAnswerUnlocked unlocks strictly when serverNow >= closeAt', () => {
  assert.equal(isModelAnswerUnlocked('2026-12-20T10:00:00Z', '2026-12-20T12:00:00Z'), false);
  assert.equal(isModelAnswerUnlocked('2026-12-20T12:00:00Z', '2026-12-20T12:00:00Z'), true);
  assert.equal(isModelAnswerUnlocked('2026-12-20T12:05:00Z', '2026-12-20T12:00:00Z'), true);
  assert.equal(isModelAnswerUnlocked('2026-12-20T12:05:00Z', null), false);
});

test('renderMathInlineHtml renders RTL SVG roots, stacked fractions, vectors, and escapes HTML', () => {
  const out = renderMathInlineHtml('[v:ب أ] = [frac(−٧; [sqrt(٢٣٨)])] <script>');
  assert.ok(out.includes('class="math-vec">ب أ</span>'));
  assert.ok(out.includes('class="ar-frac"'));
  assert.ok(out.includes('class="ar-sqrt"'));
  assert.ok(out.includes('<svg class="sqrt-svg"'));
  assert.ok(out.includes('&lt;script&gt;'));
  assert.ok(!out.includes('<script>'));
});

test('renderMathInlineHtml upgrades bare Arabic sqrt tokens like √١٤ to RTL SVG roots', () => {
  const out = renderMathInlineHtml('المعيار = √١٤');
  assert.ok(out.includes('class="ar-sqrt"'));
  assert.ok(out.includes('class="sqrt-body">١٤</span>'));
});

test('renderModelAnswerBlocksHtml structures law box, numbered steps, and whisper note', () => {
  const steps = [
    '[law] زاوية بين متجهين: جتا هـ = [frac([v:ب أ] · [v:ب جـ]; ‖[v:ب أ]‖ × ‖[v:ب جـ]‖)]',
    '[law] المركبة الجبرية = [frac([v:أ جـ] · [v:أ ب]; ‖[v:أ ب]‖)]',
    'الخطوة ١: نجهّز المتجهين',
    '[v:ب أ] = (−١ ، −٢ ، −٣)',
    'ملاحظة: نخرج المتجهين من رأس الزاوية.'
  ].join('\n');
  const html = renderModelAnswerBlocksHtml('(١) ١١٧°', steps);
  assert.ok(html.includes('class="model-final"'));
  assert.ok(html.includes('class="law-box"'));
  assert.equal((html.match(/class="law-item"/g) || []).length, 2);
  assert.ok(html.includes('class="step-item"'));
  assert.ok(html.includes('class="whisper-box"'));
});

test('isAnswerSolved detects choices, template values, or photos', () => {
  assert.equal(isAnswerSolved({ selected_choice: '٢' }), true);
  assert.equal(isAnswerSolved({ template_values: { a: '5' } }), true);
  assert.equal(isAnswerSolved({ photo_path: 'e/a/q.jpg' }), true);
  assert.equal(isAnswerSolved({ photo_preview_url: 'https://...' }), true);
  assert.equal(isAnswerSolved({ selected_choice: null, template_values: {}, photo_path: null }), false);
});

test('filterQuestionsUnified filters by question_type and solved/outcome status', () => {
  const items = [
    { id: '1', question_type: 'mcq', selected_choice: '٢', teacher_score: 1, max_points: 1, ai_uncertain: false },
    { id: '2', question_type: 'mcq', selected_choice: '٣', teacher_score: 0, max_points: 1, ai_uncertain: false },
    { id: '3', question_type: 'written_steps', selected_choice: null, photo_path: 'p/3.jpg', teacher_score: 1.5, max_points: 3, ai_uncertain: true },
    { id: '4', question_type: 'written_steps', selected_choice: null, template_values: {}, teacher_score: 0, max_points: 2, ai_uncertain: true }
  ];
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'mcq', statusFilter: 'all' }).map((x) => x.id), ['1', '2']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'written', statusFilter: 'all' }).map((x) => x.id), ['3', '4']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'correct' }).map((x) => x.id), ['1']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'partial' }).map((x) => x.id), ['3']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'wrong' }).map((x) => x.id), ['2', '4']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'unanswered' }).map((x) => x.id), ['4']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'solved' }).map((x) => x.id), ['1', '2', '3']);
  assert.deepEqual(filterQuestionsUnified(items, { typeFilter: 'all', statusFilter: 'flagged' }).map((x) => x.id), ['3', '4']);

  const withUngraded = [
    ...items,
    { id: '5', question_type: 'mcq', selected_choice: '(-8 , 20)', teacher_score: null, ai_score: null, max_points: 1, ai_uncertain: false }
  ];
  assert.deepEqual(filterQuestionsUnified(withUngraded, { typeFilter: 'all', statusFilter: 'wrong' }).map((x) => x.id), ['2', '4']);
  assert.deepEqual(filterQuestionsUnified(withUngraded, { typeFilter: 'all', statusFilter: 'correct' }).map((x) => x.id), ['1']);
  assert.deepEqual(filterQuestionsUnified(withUngraded, { typeFilter: 'all', statusFilter: 'partial' }).map((x) => x.id), ['3']);
  assert.deepEqual(filterQuestionsUnified(withUngraded, { typeFilter: 'all', statusFilter: 'solved' }).map((x) => x.id), ['1', '2', '3', '5']);
  assert.deepEqual(filterQuestionsUnified(withUngraded, { typeFilter: 'all', statusFilter: 'all' }).map((x) => x.id), ['1', '2', '3', '4', '5']);
});

test('maskApiKey and getPacificDayKey format safely', () => {
  assert.equal(maskApiKey('test_gemini_key_sample_000000000000_1234'), 'test_g•••1234');
  assert.equal(maskApiKey('short'), '••••');
  assert.match(getPacificDayKey(new Date('2026-12-19T20:00:00Z')), /^\d{4}-\d{2}-\d{2}$/);
});

test('normalizeExamShortCode validates and normalizes short exam codes', () => {
  assert.equal(normalizeExamShortCode(' 3S-Geo '), '3s-geo');
  assert.equal(normalizeExamShortCode('1s'), '1s');
  assert.equal(normalizeExamShortCode('a'), null);
  assert.equal(normalizeExamShortCode('-bad'), null);
  assert.equal(normalizeExamShortCode('bad code!'), null);
});

test('parseExamLinkParams resolves UUID exam, ?c= code, non-UUID ?exam= code, and preview flag', () => {
  assert.deepEqual(
    parseExamLinkParams('?exam=9910aeb9-3151-4a8f-bc92-0b46b5760836'),
    { examId: '9910aeb9-3151-4a8f-bc92-0b46b5760836', examCode: '', isTeacherPreview: false }
  );
  assert.deepEqual(
    parseExamLinkParams('?c=3S&teacher_preview=1'),
    { examId: '', examCode: '3s', isTeacherPreview: true }
  );
  assert.deepEqual(
    parseExamLinkParams('?exam=1S'),
    { examId: '', examCode: '1s', isTeacherPreview: false }
  );
});

test('computeOutputImageSize preserves aspect ratio, never upscales, and defaults maxEdge to 2200', () => {
  assert.deepEqual(computeOutputImageSize(4000, 3000), { width: 2200, height: 1650, scale: 0.55 });
  assert.deepEqual(computeOutputImageSize(1600, 1200), { width: 1600, height: 1200, scale: 1 });
  assert.deepEqual(computeOutputImageSize(1000, 2000, 1500), { width: 750, height: 1500, scale: 0.75 });
  assert.deepEqual(computeOutputImageSize(0, 0), { width: 1, height: 1, scale: 1 });
});

test('rotateCropRect90CW transforms crop coordinates accurately into rotated canvas bounds', () => {
  const rotated = rotateCropRect90CW({ x: 10, y: 20, w: 30, h: 40 }, 100, 200);
  assert.deepEqual(rotated, { x: 140, y: 10, w: 40, h: 30 });

  const full = rotateCropRect90CW({ x: 0, y: 0, w: 100, h: 200 }, 100, 200);
  assert.deepEqual(full, { x: 0, y: 0, w: 200, h: 100 });
});

test('validateApiKeyFormInput returns specific Arabic errors for missing label, missing key, short key, and normalizes valid input', () => {
  const noLabel = validateApiKeyFormInput('   ', 'test_gemini_key_sample_000000000000_1234', 20);
  assert.equal(noLabel.ok, false);
  assert.match(noLabel.error, /اسم المعلم/);

  const noKey = validateApiKeyFormInput('أ/ أحمد', '  ', 20);
  assert.equal(noKey.ok, false);
  assert.match(noKey.error, /الصق مفتاح/);

  const shortKey = validateApiKeyFormInput('أ/ أحمد', 'myLoginPass123', 20);
  assert.equal(shortKey.ok, false);
  assert.match(shortKey.error, /غير صحيح/);

  const valid = validateApiKeyFormInput('  أ/ أحمد  ', '  test_gemini_key_sample_000000000000_1234  ', '٢٥');
  assert.deepEqual(valid, {
    ok: true,
    label: 'أ/ أحمد',
    apiKey: 'test_gemini_key_sample_000000000000_1234',
    dailyLimit: 25,
    error: ''
  });
});

test('normalizeArabicName strips diacritics, tatweel, unifies alef/taa/yaa, and collapses spaces', () => {
  assert.equal(normalizeArabicName('  أَحْمَدُ   مُحَمَّد   عَلِيّ  '), 'احمد محمد علي');
  assert.equal(normalizeArabicName('إبراهيم مصطفى سارة'), normalizeArabicName('ابراهيم مصطفي ساره'));
  assert.equal(normalizeArabicName('آدم   المصري'), 'ادم المصري');
});

test('classifyAttemptLifecycle handles all states including expired unsubmitted in_progress', () => {
  const nowMs = Date.parse('2026-12-21T20:00:00Z');
  assert.equal(classifyAttemptLifecycle({ status: 'confirmed' }, nowMs), 'confirmed');
  assert.equal(classifyAttemptLifecycle({ status: 'awaiting_teacher' }, nowMs), 'awaiting_teacher');
  assert.equal(classifyAttemptLifecycle({ status: 'grading' }, nowMs), 'grading');
  assert.equal(
    classifyAttemptLifecycle({ status: 'in_progress', effective_deadline: '2026-12-21T21:00:00Z' }, nowMs),
    'live_solving'
  );
  assert.equal(
    classifyAttemptLifecycle({ status: 'in_progress', effective_deadline: '2026-12-21T19:59:59Z' }, nowMs),
    'expired_unsubmitted'
  );
  assert.equal(
    classifyAttemptLifecycle({ status: 'in_progress', effective_deadline: '2026-12-21T20:00:00Z' }, nowMs),
    'expired_unsubmitted'
  );
  assert.equal(classifyAttemptLifecycle({ status: 'in_progress', effective_deadline: null }, nowMs), 'live_solving');
});

test('detectLoginIdentifierKind distinguishes teacher email, Egypt phone, and unknown input', () => {
  assert.equal(detectLoginIdentifierKind('anour7234@gmail.com'), 'teacher');
  assert.equal(detectLoginIdentifierKind('01012345678'), 'student');
  assert.equal(detectLoginIdentifierKind('٠١١٢٢٣٣٤٤٥٥'), 'student');
  assert.equal(detectLoginIdentifierKind('12345'), 'unknown');
  assert.equal(detectLoginIdentifierKind(''), 'unknown');
});

test('parseSupRuns parses braced and unbraced superscripts across Latin and Arabic expressions', () => {
  assert.deepEqual(parseSupRuns('x^2 - 1'), [
    { type: 'text', val: 'x' },
    { type: 'sup', val: '2' },
    { type: 'text', val: ' - 1' }
  ]);
  assert.deepEqual(parseSupRuns('(x - 3)^2 + 1'), [
    { type: 'text', val: '(x - 3)' },
    { type: 'sup', val: '2' },
    { type: 'text', val: ' + 1' }
  ]);
  assert.deepEqual(parseSupRuns('1 - tan^2 30°'), [
    { type: 'text', val: '1 - tan' },
    { type: 'sup', val: '2' },
    { type: 'text', val: ' 30°' }
  ]);
  assert.deepEqual(parseSupRuns('س^٢'), [
    { type: 'text', val: 'س' },
    { type: 'sup', val: '٢' }
  ]);
  assert.deepEqual(parseSupRuns('2^{n-1}'), [
    { type: 'text', val: '2' },
    { type: 'sup', val: 'n-1' }
  ]);
});

test('parseMathTokens and parseCanvasLineSegments handle LTR fractions, inline fractions, vectors, and skip //', () => {
  const segs1 = parseCanvasLineSegments('\u2066f(x) = (x^2 - 4) / (x^2 - 5x + 6)\u2069 ؟');
  assert.deepEqual(segs1, [
    {
      dir: 'ltr',
      tokens: [
        { type: 'text', val: 'f(x) = ' },
        { type: 'frac', num: 'x^2 - 4', den: 'x^2 - 5x + 6' }
      ]
    },
    { dir: 'rtl', tokens: [{ type: 'text', val: ' ؟' }] }
  ]);
  assert.equal(hasCanvasRichMath('\u2066f(x) = (x^2 - 4) / (x^2 - 5x + 6)\u2069 ؟'), true);

  const segs2 = parseCanvasLineSegments('في الشكل المقابل: إذا كانت \u2066sin θ = 3/5\u2069 ، فما طول \u2066AB\u2069 ؟');
  assert.equal(segs2[1].dir, 'ltr');
  assert.deepEqual(segs2[1].tokens, [
    { type: 'text', val: 'sin θ = ' },
    { type: 'frac', num: '3', den: '5' }
  ]);

  const segs3 = parseCanvasLineSegments('\u2066(2 tan 30°) / (1 - tan^2 30°)\u2069');
  assert.deepEqual(segs3, [
    {
      dir: 'ltr',
      tokens: [{ type: 'frac', num: '2 tan 30°', den: '1 - tan^2 30°' }]
    }
  ]);

  const parallel = parseCanvasLineSegments('(2) \u2066AE // BC\u2069');
  assert.equal(parallel.some((s) => s.tokens.some((t) => t.type === 'frac')), false);
  assert.equal(hasCanvasRichMath('(2) \u2066AE // BC\u2069'), false);

  const vec = parseMathTokens('[v:أ ب] = (٣ ، ٤)');
  assert.deepEqual(vec, [
    { type: 'vec', val: 'أ ب' },
    { type: 'text', val: ' = (٣ ، ٤)' }
  ]);
});

test('renderMathInlineHtml converts parenthesized fractions and superscripts while skipping //', () => {
  const fracHtml = renderMathInlineHtml('f(x) = (x^2 - 1) / (x^2 - 3x + 2)');
  assert.ok(fracHtml.includes('class="ar-frac"'));
  assert.ok(fracHtml.includes('x<sup>2</sup> - 1'));
  assert.ok(fracHtml.includes('x<sup>2</sup> - 3x + 2'));

  const quadHtml = renderMathInlineHtml('f(x) = (x - 3)^2 + 1');
  assert.ok(quadHtml.includes('(x - 3)<sup>2</sup> + 1'));

  const parHtml = renderMathInlineHtml('AE // BC');
  assert.ok(!parHtml.includes('class="ar-frac"'));
});

test('renderMathInlineHtml isolates LRI/PDI Latin math LTR and converts inline fractions touching PDI', () => {
  const trigHtml = renderMathInlineHtml('\u2066(2 tan 30°) / (1 - tan^2 30°)\u2069');
  assert.ok(trigHtml.includes('<span class="math-expr" dir="ltr">'));
  assert.ok(trigHtml.includes('class="ar-frac" dir="ltr"'));
  assert.ok(trigHtml.includes('<span class="num" dir="ltr">2 tan 30°</span>'));
  assert.ok(trigHtml.includes('<span class="den" dir="ltr">1 - tan<sup>2</sup> 30°</span>'));

  const sinHtml = renderMathInlineHtml('إذا كانت \u2066sin θ = 3/5\u2069 ، فما طول \u2066AB\u2069 ؟');
  assert.ok(sinHtml.includes('<span class="math-expr" dir="ltr">sin θ = <span class="ar-frac"><span class="num">3</span><span class="den">5</span></span></span>'));
  assert.ok(sinHtml.includes('<span class="math-expr" dir="ltr">AB</span>'));
});

test('parseCanvasLineSegments and hasCanvasRichMath parse [sqrt(...)] and √(...) inside LTR and RTL lines', () => {
  const q5 = 'إذا كان \u2066[sqrt(3)] tan θ = 1\u2069 حيث \u2066θ\u2069 قياس زاوية حادة فما قيمة \u2066θ\u2069 ؟';
  assert.equal(hasCanvasRichMath(q5), true);
  const segsQ5 = parseCanvasLineSegments(q5);
  assert.equal(segsQ5[1].dir, 'ltr');
  assert.deepEqual(segsQ5[1].tokens, [
    { type: 'sqrt', val: '3' },
    { type: 'text', val: ' tan θ = 1' }
  ]);

  const ar = 'المعيار = [sqrt(٢٣٨)]';
  assert.equal(hasCanvasRichMath(ar), true);
  assert.deepEqual(parseCanvasLineSegments(ar), [
    {
      dir: 'rtl',
      tokens: [
        { type: 'text', val: 'المعيار = ' },
        { type: 'sqrt', val: '٢٣٨' }
      ]
    }
  ]);

  assert.deepEqual(parseMathTokens('√(x + 1)'), [{ type: 'sqrt', val: 'x + 1' }]);
});

test('findFirstUngradedIndex prioritizes null teacher_score, ai_uncertain, then unseen gradedIds', () => {
  assert.equal(findFirstUngradedIndex([]), 0);

  assert.equal(
    findFirstUngradedIndex([
      { id: 'a1', teacher_score: 1, ai_uncertain: false },
      { id: 'a2', teacher_score: null, ai_uncertain: false },
      { id: 'a3', teacher_score: 2, ai_uncertain: true }
    ]),
    1
  );

  assert.equal(
    findFirstUngradedIndex([
      { id: 'a1', teacher_score: 1, ai_uncertain: false },
      { id: 'a2', teacher_score: 2, ai_uncertain: true },
      { id: 'a3', teacher_score: 3, ai_uncertain: false }
    ]),
    1
  );

  assert.equal(
    findFirstUngradedIndex(
      [
        { id: 'a1', teacher_score: 1, ai_uncertain: false },
        { id: 'a2', teacher_score: 2, ai_uncertain: false },
        { id: 'a3', teacher_score: 3, ai_uncertain: false }
      ],
      new Set(['a1'])
    ),
    1
  );

  assert.equal(
    findFirstUngradedIndex(
      [
        { id: 'a1', teacher_score: 1, ai_uncertain: false },
        { id: 'a2', teacher_score: 2, ai_uncertain: false }
      ],
      new Set(['a1', 'a2'])
    ),
    0
  );
});

test('formatAttemptEventAr translates known events to clear Arabic and keeps unknown fallback', () => {
  assert.match(formatAttemptEventAr('warning_shown'), /تحذير أول/);
  assert.match(formatAttemptEventAr('tab_hidden'), /خرج من شاشة الامتحان/);
  assert.match(formatAttemptEventAr('tab_visible'), /رجع لشاشة الامتحان/);
  assert.match(formatAttemptEventAr('rapid_exits'), /تبديل سريع/);
  assert.match(formatAttemptEventAr('session_resume'), /أعاد فتح الامتحان/);
  assert.match(formatAttemptEventAr('camera_fallback_open'), /الكاميرا/);
  assert.equal(formatAttemptEventAr('custom_event'), 'custom_event');
  assert.equal(formatAttemptEventAr(''), '-');
});

test('safeStorage helpers handle normal and throwing storage safely', () => {
  const map = new Map();
  const okStore = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k)
  };
  assert.equal(safeStorageGet(okStore, 'missing', 'fb'), 'fb');
  assert.equal(safeStorageSet(okStore, 'k', 'v'), true);
  assert.equal(safeStorageGet(okStore, 'k'), 'v');
  assert.equal(safeStorageRemove(okStore, 'k'), true);
  assert.equal(safeStorageGet(okStore, 'k', null), null);

  const badStore = {
    getItem: () => { throw new Error('SecurityError'); },
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('SecurityError'); }
  };
  assert.equal(safeStorageGet(badStore, 'k', 'fallback'), 'fallback');
  assert.equal(safeStorageSet(badStore, 'k', 'v'), false);
  assert.equal(safeStorageRemove(badStore, 'k'), false);
  assert.equal(safeStorageGet(null, 'k', 'none'), 'none');
});

test('generateIdempotencyKey returns unique non-empty strings', () => {
  const k1 = generateIdempotencyKey();
  const k2 = generateIdempotencyKey();
  assert.equal(typeof k1, 'string');
  assert.ok(k1.length >= 10);
  assert.notEqual(k1, k2);
});

test('renderMathInlineHtml converts <=, >=, and symbolic superscripts ^ن / ^n', () => {
  const html = renderMathInlineHtml('س <= 5 و ص >= 2 و س^ن + x^n');
  assert.ok(html.includes('≤'));
  assert.ok(html.includes('≥'));
  assert.ok(!html.includes('&lt;='));
  assert.ok(!html.includes('&gt;='));
  assert.ok(html.includes('س<sup>ن</sup>'));
  assert.ok(html.includes('x<sup>n</sup>'));
});

test('parseVectorRuns and splitInlineFractions work without matchAll', () => {
  const vRuns = parseVectorRuns('أوجد [v:أ ب] + [v:ب جـ]');
  assert.deepEqual(
    vRuns,
    [
      { type: 'text', val: 'أوجد ' },
      { type: 'vec', val: 'أ ب' },
      { type: 'text', val: ' + ' },
      { type: 'vec', val: 'ب جـ' }
    ]
  );
  const fParts = splitInlineFractions('القيمة ٣/٥ أو 2/7');
  assert.deepEqual(
    fParts,
    [
      { type: 'text', val: 'القيمة ' },
      { type: 'frac', num: '٣', den: '٥' },
      { type: 'text', val: ' أو ' },
      { type: 'frac', num: '2', den: '7' }
    ]
  );
});

test('computeAttemptDurationSeconds uses started/submitted diff and falls back to answers sum', () => {
  assert.equal(
    computeAttemptDurationSeconds({
      started_at: '2026-12-21T10:00:00Z',
      submitted_at: '2026-12-21T10:38:15Z'
    }),
    2295
  );
  assert.equal(
    computeAttemptDurationSeconds({
      started_at: '2026-12-21T10:00:00Z',
      submitted_at: null,
      answers: [{ total_seconds: 120 }, { total_seconds: 45 }]
    }),
    165
  );
  assert.equal(computeAttemptDurationSeconds(null), 0);
});

test('summarizeAttemptQuestionOutcomes groups and sorts correct, partial, and wrong question numbers', () => {
  const res = summarizeAttemptQuestionOutcomes([
    { order_index: 4, teacher_score: 0, max_points: 2 },
    { order_index: 1, teacher_score: 1, max_points: 1 },
    { order_index: 3, teacher_score: null, ai_score: 1.5, max_points: 3 },
    { order_index: 2, teacher_score: 2, max_points: 2 }
  ]);
  assert.deepEqual(res, {
    correctNums: [1, 2],
    partialNums: [3],
    wrongNums: [4]
  });
});

test('buildWhatsAppPhoneUrl formats Egyptian numbers into wa.me links and rejects invalid', () => {
  const url = buildWhatsAppPhoneUrl('01012345678', 'مرحبا 27/30');
  assert.equal(url, 'https://wa.me/201012345678?text=' + encodeURIComponent('مرحبا 27/30'));
  assert.equal(buildWhatsAppPhoneUrl('٠١١٩٨٧٦٥٤٣٢', 'test'), 'https://wa.me/201198765432?text=test');
  assert.equal(buildWhatsAppPhoneUrl('12345', 'test'), '');
});

test('buildWhatsAppExamReport builds guardian and student reports with optional cheat alert and model unlock status', () => {
  const answers = [
    { order_index: 1, teacher_score: 1, max_points: 1 },
    { order_index: 2, teacher_score: 1, max_points: 2 },
    { order_index: 3, teacher_score: 0, max_points: 2 }
  ];
  const gNoCheat = buildWhatsAppExamReport({
    recipient: 'guardian',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ١ث',
    totalScore: 2,
    maxTotalScore: 5,
    durationSeconds: 2295,
    cheatExitCount: 3,
    includeCheatNote: false,
    answers
  });
  assert.match(gNoCheat, /ولي أمر الطالب: يوسف محمد علي/);
  assert.match(gNoCheat, /2 \/ 5 \(40%\)/);
  assert.match(gNoCheat, /38 د 15 ث/);
  assert.doesNotMatch(gNoCheat, /خروج/);

  const gWithCheat = buildWhatsAppExamReport({
    recipient: 'guardian',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ١ث',
    totalScore: 2,
    maxTotalScore: 5,
    durationSeconds: 2295,
    cheatExitCount: 3,
    includeCheatNote: true,
    answers
  });
  assert.match(gWithCheat, /3 مرات/);

  const sUnlocked = buildWhatsAppExamReport({
    recipient: 'student',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ١ث',
    totalScore: 2,
    maxTotalScore: 5,
    durationSeconds: 600,
    cheatExitCount: 1,
    includeCheatNote: true,
    answers,
    modelUnlocked: true
  });
  assert.match(sUnlocked, /الأسئلة الصحيحة \(1\): 1/);
  assert.match(sUnlocked, /أسئلة بدرجة جزئية \(1\): 2/);
  assert.match(sUnlocked, /الأسئلة الخاطئة \(1\): 3/);
  assert.match(sUnlocked, /مرة واحدة/);
  assert.match(sUnlocked, /ونموذج الإجابة بالخطوات/);
  assert.match(sUnlocked, /https:\/\/ahmednou\.github\.io\/ahmed-nour\/my\//);

  const sLocked = buildWhatsAppExamReport({
    recipient: 'student',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ١ث',
    totalScore: 2,
    maxTotalScore: 5,
    durationSeconds: 600,
    answers,
    modelUnlocked: false
  });
  assert.match(sLocked, /بعد انتهاء موعد الامتحان/);
});

test('isFrameMostlyBlack detects solid black and dark sensor noise while allowing readable photos', () => {
  const solidBlack = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < solidBlack.length; i += 4) {
    solidBlack[i + 3] = 255;
  }
  assert.equal(isFrameMostlyBlack(solidBlack), true);

  const darkNoise = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    const v = 3 + (i % 8); // RGB 3..10
    darkNoise[i * 4] = v;
    darkNoise[i * 4 + 1] = v;
    darkNoise[i * 4 + 2] = v;
    darkNoise[i * 4 + 3] = 255;
  }
  assert.equal(isFrameMostlyBlack(darkNoise), true);

  const paperWithInk = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    const v = i % 10 === 0 ? 20 : 220;
    paperWithInk[i * 4] = v;
    paperWithInk[i * 4 + 1] = v;
    paperWithInk[i * 4 + 2] = v;
    paperWithInk[i * 4 + 3] = 255;
  }
  assert.equal(isFrameMostlyBlack(paperWithInk), false);

  const dimReadable = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    dimReadable[i * 4] = 35;
    dimReadable[i * 4 + 1] = 35;
    dimReadable[i * 4 + 2] = 35;
    dimReadable[i * 4 + 3] = 255;
  }
  assert.equal(isFrameMostlyBlack(dimReadable), false);

  assert.equal(isFrameMostlyBlack([]), false);
  assert.equal(isFrameMostlyBlack(null), false);
});

test('normalizeRotationDeg and computeRotatedBoxSize snap angles and swap 90/270 dimensions', () => {
  assert.equal(normalizeRotationDeg(0), 0);
  assert.equal(normalizeRotationDeg(90), 90);
  assert.equal(normalizeRotationDeg(-90), 270);
  assert.equal(normalizeRotationDeg(360), 0);
  assert.equal(normalizeRotationDeg(450), 90);
  assert.equal(normalizeRotationDeg(null), 0);

  assert.deepEqual(computeRotatedBoxSize(1000, 600, 0), { width: 1000, height: 600 });
  assert.deepEqual(computeRotatedBoxSize(1000, 600, 90), { width: 600, height: 1000 });
  assert.deepEqual(computeRotatedBoxSize(1000, 600, 180), { width: 1000, height: 600 });
  assert.deepEqual(computeRotatedBoxSize(1000, 600, 270), { width: 600, height: 1000 });
});

test('normalizeMaxCheatExits handles Arabic digits, bounds 0..20, and defaults invalid to 0', () => {
  assert.equal(normalizeMaxCheatExits('٣'), 3);
  assert.equal(normalizeMaxCheatExits('5'), 5);
  assert.equal(normalizeMaxCheatExits(-2), 0);
  assert.equal(normalizeMaxCheatExits(99), 20);
  assert.equal(normalizeMaxCheatExits(''), 0);
  assert.equal(normalizeMaxCheatExits(null), 0);
  assert.equal(normalizeMaxCheatExits('abc'), 0);
});

test('shouldAutoSubmitForCheating enforces positive limit and disables when limit is 0', () => {
  assert.equal(shouldAutoSubmitForCheating(3, 3), true);
  assert.equal(shouldAutoSubmitForCheating(4, 3), true);
  assert.equal(shouldAutoSubmitForCheating(2, 3), false);
  assert.equal(shouldAutoSubmitForCheating(5, 0), false);
  assert.equal(shouldAutoSubmitForCheating(10, -1), false);
});

test('isLikelySplitScreen ignores soft keyboard height shrink and flags real split-screen', () => {
  assert.equal(
    isLikelySplitScreen({
      innerWidth: 390,
      innerHeight: 460,
      baselineWidth: 390,
      baselineHeight: 800,
      isInputFocused: true
    }),
    false
  );
  assert.equal(
    isLikelySplitScreen({
      innerWidth: 390,
      innerHeight: 780,
      baselineWidth: 390,
      baselineHeight: 800,
      isInputFocused: false
    }),
    false
  );
  assert.equal(
    isLikelySplitScreen({
      innerWidth: 260,
      innerHeight: 800,
      baselineWidth: 390,
      baselineHeight: 800,
      isInputFocused: false
    }),
    true
  );
  assert.equal(
    isLikelySplitScreen({
      innerWidth: 390,
      innerHeight: 500,
      baselineWidth: 390,
      baselineHeight: 800,
      isInputFocused: false
    }),
    true
  );
  assert.equal(
    isLikelySplitScreen({ innerWidth: 390, innerHeight: 500, baselineWidth: 0, baselineHeight: 0 }),
    false
  );
});

test('formatAttemptEventAr translates hardened anti-cheat event types', () => {
  for (const ev of [
    'fullscreen_exit',
    'split_screen',
    'copy_paste',
    'screenshot_key',
    'devtools_key',
    'auto_submit_cheat'
  ]) {
    const label = formatAttemptEventAr(ev);
    assert.notEqual(label, ev, `Missing Arabic label for ${ev}`);
    assert.match(label, /[\u0600-\u06FF]/);
  }
});

test('getGenderedLabel supports male/female across DREAMS (incl. maker) and RANKS', () => {
  const maker = DREAMS.find((d) => d.id === 'maker');
  assert.ok(maker, 'Expected maker dream in DREAMS');
  assert.equal(getGenderedLabel(maker, 'male'), 'صانع المستقبل');
  assert.equal(getGenderedLabel(maker, 'female'), 'صانعة المستقبل');

  const silver = RANKS.find((r) => r.id === 'silver');
  const legend = RANKS.find((r) => r.id === 'diamond');
  assert.equal(getGenderedLabel(silver, 'male'), 'مُتقدّم');
  assert.equal(getGenderedLabel(silver, 'female'), 'مُتقدّمة');
  assert.equal(getGenderedLabel(legend, 'male'), 'الأسطورة');
  assert.equal(getGenderedLabel(legend, 'female'), 'الأسطورة');
  assert.equal(AVATAR_ICONS.length, 11);
  assert.equal(AVATAR_BGS.length, 8);
});

test('formatHonorDisplayName and getStudentInitials format privacy-safe Arabic labels', () => {
  assert.equal(formatHonorDisplayName('سلمى إبراهيم حسن'), 'سلمى إ.');
  assert.equal(formatHonorDisplayName('  يوسف   محمد  علي '), 'يوسف م.');
  assert.equal(formatHonorDisplayName('أحمد'), 'أحمد');
  assert.equal(formatHonorDisplayName(''), 'طالب');

  assert.equal(getStudentInitials('يوسف محمد علي'), 'ي م');
  assert.equal(getStudentInitials('سلمى'), 'س');
  assert.equal(getStudentInitials(''), 'ط');
});

test('getRankInfo returns current tier, next tier, progress percent, and remaining XP', () => {
  const r0 = getRankInfo(410);
  assert.equal(r0.cur.id, 'silver');
  assert.equal(r0.next.id, 'gold');
  assert.equal(r0.remaining, 40);
  assert.equal(r0.pct, 84);

  const top = getRankInfo(1400);
  assert.equal(top.cur.id, 'diamond');
  assert.equal(top.next, null);
  assert.equal(top.pct, 100);
  assert.equal(top.remaining, 0);
});

test('computeAttemptXp enforces clean shield, excusedCheat, honorRevoked, and streak cap', () => {
  assert.equal(
    computeAttemptXp({ score: 27, maxScore: 30, cheatCount: 1, excusedCheat: false, honorRevoked: false, streakBefore: 3, teacherStar: true }),
    0
  );
  assert.equal(
    computeAttemptXp({ score: 27, maxScore: 30, cheatCount: 0, excusedCheat: false, honorRevoked: true, streakBefore: 3, teacherStar: true }),
    0
  );
  // 90 + 30 shield + 30 streak + 25 star = 175
  assert.equal(
    computeAttemptXp({ score: 27, maxScore: 30, cheatCount: 2, excusedCheat: true, honorRevoked: false, streakBefore: 3, teacherStar: true }),
    175
  );
  // streak cap at 50 (streakBefore = 9 -> 50, not 90)
  assert.equal(
    computeAttemptXp({ score: 30, maxScore: 30, cheatCount: 0, excusedCheat: false, honorRevoked: false, streakBefore: 9, teacherStar: false }),
    180
  );
});

test('computeStudentGamification deduplicates retakes, splits 30-day window, and resets shield on cheat', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00Z');
  const attempts = [
    // Older than 30 days -> counts in lifetimeXp only
    {
      exam_id: 'ex-old',
      status: 'confirmed',
      confirmed_at: '2026-10-01T12:00:00Z',
      total_score: 20,
      max_total_score: 20,
      cheat_exit_count: 0,
      excused_cheat: false,
      honor_revoked: false,
      teacher_star: false
    },
    // Retake pair for same exam_id -> latest confirmed attempt wins (no double XP)
    {
      exam_id: 'ex-2',
      status: 'confirmed',
      confirmed_at: '2026-12-10T12:00:00Z',
      total_score: 15,
      max_total_score: 30,
      cheat_exit_count: 0,
      excused_cheat: false,
      honor_revoked: false,
      teacher_star: false
    },
    {
      exam_id: 'ex-2',
      status: 'confirmed',
      confirmed_at: '2026-12-12T12:00:00Z',
      total_score: 27,
      max_total_score: 30,
      cheat_exit_count: 0,
      excused_cheat: false,
      honor_revoked: false,
      teacher_star: true
    }
  ];

  const cleanStats = computeStudentGamification(attempts, nowMs);
  // ex-old: 100 + 30 + 0 = 130 (streak becomes 1)
  // ex-2 (latest only): 90 + 30 + 10 + 25 = 155 (streak becomes 2)
  assert.equal(cleanStats.lifetimeXp, 285);
  assert.equal(cleanStats.honorWindowXp, 155);
  assert.equal(cleanStats.streak, 2);
  assert.equal(cleanStats.cleanShieldActive, true);
  assert.equal(cleanStats.rank.cur.id, 'silver');
  assert.ok(cleanStats.earnedBadges.includes('clean'));
  assert.ok(cleanStats.earnedBadges.includes('steps'));

  const withCheat = attempts.concat([
    {
      exam_id: 'ex-3',
      status: 'confirmed',
      confirmed_at: '2026-12-20T12:00:00Z',
      total_score: 29,
      max_total_score: 30,
      cheat_exit_count: 2,
      excused_cheat: false,
      honor_revoked: false,
      teacher_star: false
    }
  ]);
  const cheatedStats = computeStudentGamification(withCheat, nowMs);
  assert.equal(cheatedStats.streak, 0);
  assert.equal(cheatedStats.cleanShieldActive, false);
  assert.equal(cheatedStats.honorWindowXp, 155);
});

test('sanitizeStudentProfilePatch allowlists only safe profile fields and strips tampered XP', () => {
  const clean = sanitizeStudentProfilePatch({
    gender: 'female',
    dream_id: 'maker',
    avatar_mode: 'icon',
    avatar_icon: '🛠️',
    avatar_bg_id: 'emerald',
    hide_from_honor_board: true,
    xp: 9999,
    rank: 'diamond',
    streak: 50,
    total_score: 100
  });
  assert.deepEqual(clean, {
    gender: 'female',
    dream_id: 'maker',
    avatar_mode: 'icon',
    avatar_icon: '🛠️',
    avatar_bg_id: 'emerald',
    hide_from_honor_board: true
  });
  assert.equal('xp' in clean, false);

  const bad = sanitizeStudentProfilePatch({
    gender: 'alien',
    dream_id: 'invalid_dream',
    avatar_mode: 'upload',
    avatar_icon: '<script>',
    avatar_bg_id: 'rainbow'
  });
  assert.deepEqual(bad, {});
});

test('shouldCountLeaveEvent separates blur-only grace from real document.hidden leaves', () => {
  assert.equal(
    shouldCountLeaveEvent(1500, { minAwayMs: 800, wasDocumentHidden: false, blurGraceMs: 2500 }),
    false
  );
  assert.equal(
    shouldCountLeaveEvent(2600, { minAwayMs: 800, wasDocumentHidden: false, blurGraceMs: 2500 }),
    true
  );
  assert.equal(
    shouldCountLeaveEvent(1500, { minAwayMs: 800, wasDocumentHidden: true, blurGraceMs: 2500 }),
    true
  );
  assert.equal(
    shouldCountLeaveEvent(500, { minAwayMs: 800, wasDocumentHidden: true, blurGraceMs: 2500 }),
    false
  );
});

test('buildWhatsAppExamReport includes clean-shield stamp only for clean or excused non-revoked attempts', () => {
  const cleanMsg = buildWhatsAppExamReport({
    recipient: 'guardian',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ٣ث',
    totalScore: 28,
    maxTotalScore: 30,
    durationSeconds: 1800,
    cheatExitCount: 0,
    includeCheatNote: true
  });
  assert.match(cleanMsg, /ختم الأمانة: حل نظيف بالكامل بدون أي خروج/);

  const excusedMsg = buildWhatsAppExamReport({
    recipient: 'guardian',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ٣ث',
    totalScore: 28,
    maxTotalScore: 30,
    durationSeconds: 1800,
    cheatExitCount: 1,
    excusedCheat: true,
    includeCheatNote: true
  });
  assert.match(excusedMsg, /ختم الأمانة: حل نظيف بالكامل بدون أي خروج/);
  assert.doesNotMatch(excusedMsg, /تم رصد خروج الطالب/);

  const revokedMsg = buildWhatsAppExamReport({
    recipient: 'guardian',
    studentName: 'يوسف محمد علي',
    examTitle: 'امتحان ٣ث',
    totalScore: 28,
    maxTotalScore: 30,
    durationSeconds: 1800,
    cheatExitCount: 0,
    honorRevoked: true,
    includeCheatNote: true
  });
  assert.doesNotMatch(revokedMsg, /ختم الأمانة/);
});

test('classifyExamScheduleStatus classifies draft, scheduled, live, and closed exams accurately', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00Z');
  assert.equal(classifyExamScheduleStatus(null, nowMs), 'draft');
  assert.equal(
    classifyExamScheduleStatus({ is_published: false, open_at: '2026-12-20T00:00:00Z', close_at: '2026-12-25T00:00:00Z' }, nowMs),
    'draft'
  );
  assert.equal(
    classifyExamScheduleStatus({ is_published: true, open_at: '2026-12-23T00:00:00Z', close_at: '2026-12-25T00:00:00Z' }, nowMs),
    'scheduled'
  );
  assert.equal(
    classifyExamScheduleStatus({ is_published: true, open_at: '2026-12-20T00:00:00Z', close_at: '2026-12-25T00:00:00Z' }, nowMs),
    'live'
  );
  assert.equal(
    classifyExamScheduleStatus({ is_published: true, open_at: '2026-12-10T00:00:00Z', close_at: '2026-12-22T11:59:59Z' }, nowMs),
    'closed'
  );
});

test('buildMonthGridCells returns Saturday-first grid with exact leading nulls and leap year support', () => {
  // Dec 2026: Dec 1 is Tuesday (JS getDay=2 -> Sat-first offset = (2+1)%7 = 3)
  const dec2026 = buildMonthGridCells(2026, 11);
  assert.equal(dec2026.length, 3 + 31);
  assert.deepEqual(dec2026.slice(0, 3), [null, null, null]);
  assert.deepEqual(dec2026[3], { day: 1, dateKey: '2026-12-01' });
  assert.deepEqual(dec2026[dec2026.length - 1], { day: 31, dateKey: '2026-12-31' });

  // Feb 2028 (leap year): Feb 1 is Tuesday (offset 3), 29 days
  const feb2028 = buildMonthGridCells(2028, 1);
  assert.equal(feb2028.filter(Boolean).length, 29);
  assert.deepEqual(feb2028[feb2028.length - 1], { day: 29, dateKey: '2028-02-29' });

  // Jan 2027: Jan 1 is Friday (JS getDay=5 -> Sat-first offset = (5+1)%7 = 6)
  const jan2027 = buildMonthGridCells(2027, 0);
  assert.equal(jan2027.slice(0, 6).every((c) => c === null), true);
  assert.deepEqual(jan2027[6], { day: 1, dateKey: '2027-01-01' });
});

test('buildExamCalendarMarkers indexes open/close days, filters by canonical grade, excludes self, and skips invalid dates', () => {
  const canon = (g) => {
    if (g === 'الصف الثالث الثانوي' || g === '3s') return '3s';
    if (g === 'الصف الأول الثانوي' || g === '1s') return '1s';
    return String(g || '');
  };
  const exams = [
    { id: 'self', title: 'امتحان حالي', grade_level: '3s', is_published: false, open_at: '2026-12-26T18:00:00', close_at: '2026-12-29T23:59:00' },
    { id: 'g3-pub', title: 'هندسة فراغية', grade_level: 'الصف الثالث الثانوي', is_published: true, open_at: '2026-12-18T18:00:00', close_at: '2026-12-26T23:59:00' },
    { id: 'g3-draft', title: 'استاتيكا مسودة', grade_level: '3s', is_published: false, open_at: '2026-12-30T19:00:00', close_at: '2026-12-31T23:59:00' },
    { id: 'g1-pub', title: 'أولى ثانوي', grade_level: 'الصف الأول الثانوي', is_published: true, open_at: '2026-12-25T16:00:00', close_at: '2026-12-27T22:00:00' },
    { id: 'bad', title: 'تالف', grade_level: '3s', is_published: true, open_at: null, close_at: 'not-a-date' }
  ];

  const only3s = buildExamCalendarMarkers(exams, { excludeExamId: 'self', gradeKey: '3s', canonicalGradeFn: canon });
  assert.equal(only3s['2026-12-25'], undefined);
  assert.equal(only3s['2026-12-18'].length, 1);
  assert.equal(only3s['2026-12-18'][0].type, 'open');
  assert.equal(only3s['2026-12-18'][0].isDraft, false);
  assert.equal(only3s['2026-12-18'][0].time24, '18:00');
  assert.equal(only3s['2026-12-26'].length, 1);
  assert.equal(only3s['2026-12-26'][0].type, 'close');
  assert.equal(only3s['2026-12-30'][0].isDraft, true);

  const allGrades = buildExamCalendarMarkers(exams, { excludeExamId: 'self', gradeKey: '', canonicalGradeFn: canon });
  assert.equal(allGrades['2026-12-25'].length, 1);
  assert.equal(allGrades['2026-12-25'][0].exam.id, 'g1-pub');
});

test('listMonthScheduledExams lists unique exams opening or closing in a month sorted chronologically', () => {
  const canon = (g) => (g === 'الصف الثالث الثانوي' || g === '3s' ? '3s' : String(g || ''));
  const exams = [
    { id: 'self', title: 'حالي', grade_level: '3s', is_published: false, open_at: '2026-12-26T18:00:00', close_at: '2026-12-29T23:59:00' },
    { id: 'late', title: 'متأخر', grade_level: '3s', is_published: false, open_at: '2026-12-30T19:00:00', close_at: '2026-12-31T23:59:00' },
    { id: 'span', title: 'فراغية', grade_level: 'الصف الثالث الثانوي', is_published: true, open_at: '2026-12-18T18:00:00', close_at: '2027-01-17T23:59:00' },
    { id: 'other-grade', title: '١ث', grade_level: '1s', is_published: true, open_at: '2026-12-25T16:00:00', close_at: '2026-12-27T22:00:00' }
  ];

  const dec3s = listMonthScheduledExams(exams, 2026, 11, { excludeExamId: 'self', gradeKey: '3s', canonicalGradeFn: canon });
  assert.deepEqual(dec3s.map((x) => x.exam.id), ['span', 'late']);
  assert.equal(dec3s[0].opensInMonth, true);
  assert.equal(dec3s[0].closesInMonth, false);

  const jan3s = listMonthScheduledExams(exams, 2027, 0, { excludeExamId: 'self', gradeKey: '3s', canonicalGradeFn: canon });
  assert.deepEqual(jan3s.map((x) => x.exam.id), ['span']);
  assert.equal(jan3s[0].opensInMonth, false);
  assert.equal(jan3s[0].closesInMonth, true);
});

test('evaluateExamWindow blocks reversed/equal windows and warns when window is shorter than exam duration', () => {
  const reversed = evaluateExamWindow('2026-12-26T20:00', '2026-12-26T19:00', 60);
  assert.equal(reversed.valid, false);
  assert.match(reversed.error, /بعد موعد الفتح/);

  const equal = evaluateExamWindow('2026-12-26T20:00', '2026-12-26T20:00', 60);
  assert.equal(equal.valid, false);

  const shortWin = evaluateExamWindow('2026-12-26T20:00', '2026-12-26T20:30', 90);
  assert.equal(shortWin.valid, true);
  assert.equal(shortWin.windowMinutes, 30);
  assert.equal(shortWin.error, '');
  assert.match(shortWin.warning, /أقل من مدة الامتحان/);

  const okWin = evaluateExamWindow('2026-12-26T18:00', '2026-12-26T23:59', 90);
  assert.equal(okWin.valid, true);
  assert.equal(okWin.error, '');
  assert.equal(okWin.warning, '');
});

test('needsSegmentedCanvasDraw routes LRI/PDI isolate lines through segmented canvas renderer to prevent Android Chrome Arabic reversal', () => {
  assert.equal(needsSegmentedCanvasDraw('ما معادلة محور تماثل الدالة التربيعية \u2066f\u2069 حيث'), true);
  assert.equal(needsSegmentedCanvasDraw('أوجد قيمة س في المعادلة التالية'), false);
  assert.equal(needsSegmentedCanvasDraw('إذا كان س^٢ = ٩'), true);
});

test('isEquationTemplatePart and sanitizeEquationInput support Arabic equations with variables, +, =, and ²', () => {
  assert.equal(isEquationTemplatePart({ type: 'box', id: 'eq', placeholder: '' }), true);
  assert.equal(isEquationTemplatePart({ type: 'box', id: 'x', placeholder: 'اكتب المعادلة' }), true);
  assert.equal(isEquationTemplatePart({ type: 'box', id: 'x', placeholder: '؟' }), false);
  assert.equal(isEquationTemplatePart({ type: 'text', val: 'س =' }), false);
  assert.equal(sanitizeEquationInput('س² + ٥س − ٦ = ٠'), 'س² + ٥س − ٦ = ٠');
  assert.equal(sanitizeEquationInput('2س^2 + 9س + 10 = 0!@#'), '2س^2 + 9س + 10 = 0');
});

test('validateStudentPhones allows parent-phone-only only when opted in and blocks duplicate phones otherwise', () => {
  const sameBlocked = validateStudentPhones({
    studentPhone: '01012345678',
    guardianPhone: '01012345678',
    usesGuardianPhone: false
  });
  assert.equal(sameBlocked.ok, false);
  assert.match(sameBlocked.error, /مختلفاً/);

  const badGuardian = validateStudentPhones({
    studentPhone: '',
    guardianPhone: '01012',
    usesGuardianPhone: true
  });
  assert.equal(badGuardian.ok, false);

  const parentOnlyOk = validateStudentPhones({
    studentPhone: 'invalid-ignored',
    guardianPhone: '٠١٠٩٨٧٦٥٤٣٢',
    usesGuardianPhone: true
  });
  assert.equal(parentOnlyOk.ok, true);
  assert.equal(parentOnlyOk.studentPhone, '01098765432');
  assert.equal(parentOnlyOk.guardianPhone, '01098765432');

  const distinctOk = validateStudentPhones({
    studentPhone: '01012345678',
    guardianPhone: '01123456789',
    usesGuardianPhone: false
  });
  assert.equal(distinctOk.ok, true);
  assert.equal(distinctOk.studentPhone, '01012345678');
  assert.equal(distinctOk.guardianPhone, '01123456789');
});

test('selectCommandCenterExams puts all live exams first (even >4), pads with scheduled up to 4, and skips closed/draft', () => {
  const nowMs = Date.parse('2026-12-24T12:00:00Z');
  const baseExams = [
    { id: 'sched-late', is_published: true, open_at: '2026-12-27T10:00:00Z', close_at: '2026-12-28T10:00:00Z' },
    { id: 'closed-1', is_published: true, open_at: '2026-12-10T10:00:00Z', close_at: '2026-12-16T10:00:00Z' },
    { id: 'draft-1', is_published: false, open_at: '2026-12-25T10:00:00Z', close_at: '2026-12-26T10:00:00Z' },
    { id: 'live-1', is_published: true, open_at: '2026-12-24T08:00:00Z', close_at: '2026-12-24T18:00:00Z' },
    { id: 'sched-soon', is_published: true, open_at: '2026-12-25T10:00:00Z', close_at: '2026-12-26T10:00:00Z' },
    { id: 'sched-3', is_published: true, open_at: '2026-12-26T10:00:00Z', close_at: '2026-12-27T10:00:00Z' },
    { id: 'sched-4', is_published: true, open_at: '2026-12-28T10:00:00Z', close_at: '2026-12-29T10:00:00Z' }
  ];
  assert.deepEqual(
    selectCommandCenterExams(baseExams, nowMs).map((e) => e.id),
    ['live-1', 'sched-soon', 'sched-3', 'sched-late']
  );

  const fiveLive = [1, 2, 3, 4, 5].map((n) => ({
    id: `live-${n}`,
    is_published: true,
    open_at: '2026-12-24T08:00:00Z',
    close_at: `2026-12-2${3 + n}T18:00:00Z`
  })).concat([{ id: 'sched-extra', is_published: true, open_at: '2026-12-29T10:00:00Z', close_at: '2026-12-30T10:00:00Z' }]);

  assert.deepEqual(
    selectCommandCenterExams(fiveLive, nowMs).map((e) => e.id),
    ['live-1', 'live-2', 'live-3', 'live-4', 'live-5']
  );
});

test('shouldTriggerCardSwipe requires deliberate long horizontal swipe and ignores accidental drift/interactive touches', () => {
  assert.equal(shouldTriggerCardSwipe({ dx: -65, dy: 5, elapsedMs: 250, isMultiTouch: false, startedInteractive: false }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -140, dy: 60, elapsedMs: 250, isMultiTouch: false, startedInteractive: false }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -130, dy: 55, elapsedMs: 250, isMultiTouch: false, startedInteractive: false }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -130, dy: 10, elapsedMs: 900, isMultiTouch: false, startedInteractive: false }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -130, dy: 10, elapsedMs: 250, isMultiTouch: true, startedInteractive: false }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -130, dy: 10, elapsedMs: 250, isMultiTouch: false, startedInteractive: true }), null);
  assert.equal(shouldTriggerCardSwipe({ dx: -130, dy: 10, elapsedMs: 250, isMultiTouch: false, startedInteractive: false }), 'next');
  assert.equal(shouldTriggerCardSwipe({ dx: 130, dy: -12, elapsedMs: 250, isMultiTouch: false, startedInteractive: false }), 'prev');
});

test('validatePortalLoginInput returns specific Egyptian phone length and PIN errors', () => {
  const shortPhone = validatePortalLoginInput('01012', '12');
  assert.equal(shortPhone.ok, false);
  assert.match(shortPhone.error, /١١ رقماً/);

  const badPin = validatePortalLoginInput('01012345678', '12');
  assert.equal(badPin.ok, false);
  assert.match(badPin.error, /٤ إلى ٦ أرقام/);

  const goodStu = validatePortalLoginInput('٠١٠١٢٣٤٥٦٧٨', '4321');
  assert.equal(goodStu.ok, true);
  assert.equal(goodStu.kind, 'student');
  assert.equal(goodStu.identifier, '01012345678');

  const goodTeacher = validatePortalLoginInput('anour7234@gmail.com', 'secret');
  assert.equal(goodTeacher.ok, true);
  assert.equal(goodTeacher.kind, 'teacher');
});

test('buildSubmitConfirmMessageAr warns with exact missing Arabic numbers when questions are unanswered or incomplete', () => {
  const qs = [
    { id: 'q1', question_type: 'mcq', require_photo: false },
    {
      id: 'q2',
      question_type: 'written_steps',
      require_photo: true,
      answer_template: [{ type: 'box', id: 'b1' }]
    },
    { id: 'q3', question_type: 'mcq', require_photo: false }
  ];

  const allSolved = buildSubmitConfirmMessageAr(qs, {
    q1: { selected_choice: 'أ' },
    q2: { template_values: { b1: '4' }, photo_path: 'exam/att/q2.jpg' },
    q3: { selected_choice: 'ب' }
  });
  assert.match(allSolved, /تم حل ٣ من ٣ سؤال/);
  assert.doesNotMatch(allSolved, /بدون إجابة/);

  const partial = buildSubmitConfirmMessageAr(qs, {
    q1: { selected_choice: 'أ' },
    q2: { template_values: { b1: '4' }, photo_path: '' },
    q3: {}
  });
  assert.match(partial, /تم حل ١ من ٣ سؤال فقط/);
  assert.match(partial, /سؤالان/);
  assert.ok(partial.includes('\u2066(٢، ٣)\u2069'));
  assert.match(partial, /هل أنت متأكد من تسليم الامتحان؟/);

  const noneSolved = buildSubmitConfirmMessageAr(qs.slice(0, 2), {});
  assert.match(noneSolved, /تم حل ٠ من ٢ سؤال فقط/);
  assert.ok(noneSolved.includes('\u2066(١، ٢)\u2069'));
});

test('student.js cache-busts exam-core.js import and exam.css keeps AA contrast on gold text/badges', () => {
  const studentJs = fs.readFileSync(new URL('../assets/exam/student.js', import.meta.url), 'utf8');
  assert.match(studentJs, /from ['"]\.\.\/core\/exam-core\.js\?v=[0-9a-zA-Z]+['"]/);

  const examCss = fs.readFileSync(new URL('../assets/exam/exam.css', import.meta.url), 'utf8');
  assert.match(examCss, /\.honor-row\.top1 \.honor-rank-dot\s*\{\s*background:\s*var\(--amber-dark\)/);
  assert.match(examCss, /\.override-btn\.active-star\s*\{[^}]*color:\s*var\(--amber-dark\)/);
});

test('teacher.html & main.js use ?v=20261227a cache-busters, calc.html avoids offline claim, and lockOutReplacedSession has no duplicate call', () => {
  const teacherHtml = fs.readFileSync(new URL('../teacher.html', import.meta.url), 'utf8');
  assert.match(teacherHtml, /assets\/teacher\/main\.js\?v=20261227a/);

  const teacherMainJs = fs.readFileSync(new URL('../assets/teacher/main.js', import.meta.url), 'utf8');
  assert.match(teacherMainJs, /\.\.\/core\/exam-core\.js\?v=20261227a/);
  assert.match(teacherMainJs, /const MODULE_VER = '20261227a'/);
  assert.match(teacherMainJs, /\.\/exams\.js\?v=\$\{MODULE_VER\}/);

  const calcHtml = fs.readFileSync(new URL('../calc.html', import.meta.url), 'utf8');
  assert.doesNotMatch(calcHtml, /تعمل بدون إنترنت/);

  const studentJs = fs.readFileSync(new URL('../assets/exam/student.js', import.meta.url), 'utf8');
  const lockFnMatch = studentJs.match(/function lockOutReplacedSession[\s\S]*?\n\}/);
  assert.ok(lockFnMatch, 'lockOutReplacedSession should exist');
  const permCalls = lockFnMatch[0].match(/applyCalculatorPermission\(false\)/g) || [];
  assert.equal(permCalls.length, 1);
});

test('computeRetryDelayMs applies exponential backoff with jitter bounds and respects maxDelayMs', () => {
  assert.equal(computeRetryDelayMs(0, 350, 3000, false), 350);
  assert.equal(computeRetryDelayMs(1, 350, 3000, false), 700);
  assert.equal(computeRetryDelayMs(2, 350, 3000, false), 1400);
  assert.equal(computeRetryDelayMs(4, 350, 3000, false), 3000);
  assert.equal(computeRetryDelayMs(0, 0, 1000, () => 0.5), 0);

  const low = computeRetryDelayMs(1, 400, 3000, () => 0);
  const mid = computeRetryDelayMs(1, 400, 3000, () => 0.5);
  const high = computeRetryDelayMs(1, 400, 3000, () => 1);
  assert.equal(low, 400);
  assert.equal(mid, 600);
  assert.equal(high, 800);

  const capped = computeRetryDelayMs(10, 500, 1200, () => 1);
  assert.equal(capped, 1200);
});

test('fetchWithRetry recovers from transient 503s and network errors while failing fast on 400/401/403/404/409', async () => {
  const origFetch = globalThis.fetch;
  try {
    // 1. Two consecutive 503 responses then 200 OK
    let calls503 = 0;
    globalThis.fetch = async () => {
      calls503 += 1;
      if (calls503 <= 2) return new Response('busy', { status: 503 });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const r503 = await fetchWithRetry('https://example.test/api', { method: 'POST' }, { retries: 2, baseDelayMs: 1, maxDelayMs: 5, jitter: true });
    assert.equal(r503.status, 200);
    assert.equal(calls503, 3);

    // 2. Network throw then recovery
    let callsNet = 0;
    globalThis.fetch = async () => {
      callsNet += 1;
      if (callsNet === 1) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const rNet = await fetchWithRetry('https://example.test/net', {}, { retries: 2, baseDelayMs: 1, maxDelayMs: 5, jitter: true });
    assert.equal(rNet.status, 200);
    assert.equal(callsNet, 2);

    // 3. Non-retryable 400, 401, 403, 404, 409 fail immediately (1 attempt)
    for (const status of [400, 401, 403, 404, 409]) {
      let c = 0;
      globalThis.fetch = async () => {
        c += 1;
        return new Response(JSON.stringify({ error: 'nope' }), { status });
      };
      const res = await fetchWithRetry('https://example.test/err', {}, { retries: 2, baseDelayMs: 1, maxDelayMs: 5 });
      assert.equal(res.status, status);
      assert.equal(c, 1, `Expected HTTP ${status} not to retry`);
    }

    // 4. shouldRetry override
    let callsOverride = 0;
    globalThis.fetch = async () => {
      callsOverride += 1;
      return new Response('conflict', { status: 409 });
    };
    const rOverride = await fetchWithRetry(
      'https://example.test/ovr',
      {},
      { retries: 1, baseDelayMs: 1, maxDelayMs: 5, shouldRetry: (res) => Boolean(res && res.status === 409) }
    );
    assert.equal(rOverride.status, 409);
    assert.equal(callsOverride, 2);

    // 5. Exhausted network throws rethrow original error
    let callsFail = 0;
    globalThis.fetch = async () => {
      callsFail += 1;
      throw new Error('NET_DOWN');
    };
    await assert.rejects(
      () => fetchWithRetry('https://example.test/down', {}, { retries: 2, baseDelayMs: 1, maxDelayMs: 5 }),
      /NET_DOWN/
    );
    assert.equal(callsFail, 3);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('isSeniorGrade identifies 1s-3s grades across IDs, Arabic short codes, and full names', () => {
  for (const g of ['1s', '2s', '3s', '١ث', '٢ث', '٣ث', 'الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي']) {
    assert.equal(isSeniorGrade(g), true, `expected senior for ${g}`);
  }
  for (const g of ['4p', '5p', '6p', '1m', '2m', '3m', '٤ب', '٥ب', '٣ع', '', null, undefined]) {
    assert.equal(isSeniorGrade(g), false, `expected non-senior for ${String(g)}`);
  }
});

test('shouldShowStudentOnboarding respects both DB onboarding_completed_at and local fallback', () => {
  assert.equal(shouldShowStudentOnboarding(null, null), false);
  assert.equal(shouldShowStudentOnboarding({}, null), false);
  assert.equal(shouldShowStudentOnboarding({ id: 'stu-1', onboarding_completed_at: null }, null), true);
  assert.equal(shouldShowStudentOnboarding({ id: 'stu-1' }, ''), true);
  assert.equal(shouldShowStudentOnboarding({ id: 'stu-1', onboarding_completed_at: '2026-12-27T10:00:00Z' }, null), false);
  assert.equal(shouldShowStudentOnboarding({ id: 'stu-1', onboarding_completed_at: null }, '2026-12-27T10:00:00Z'), false);
});

test('getOnboardingTourSteps returns exactly 2 cards with full feminine Arabic and 1s-3s calculator gating', () => {
  const fSenior = getOnboardingTourSteps('female', '3s');
  assert.equal(fSenior.length, 2);
  assert.equal(fSenior[0].id, 'exam_and_results');
  assert.equal(fSenior[1].id, 'xp_and_tools');

  const fText = JSON.stringify(fSenior);
  assert.match(fText, /ابقي/);
  assert.match(fText, /افتحي/);
  assert.match(fText, /حافظي/);
  assert.match(fText, /يمكنكِ/);
  assert.doesNotMatch(fText, /ابقَ/);
  assert.doesNotMatch(fText, /حتى تكون جاهزاً/);
  assert.match(fText, /991 ES/);
  assert.match(fText, /الدروس التفاعلية/);
  assert.match(fText, /قيد التجهيز/);

  const fJunior = getOnboardingTourSteps('female', '5p');
  assert.equal(fJunior.length, 2);
  const fJuniorText = JSON.stringify(fJunior);
  assert.doesNotMatch(fJuniorText, /991 ES/);
  assert.match(fJuniorText, /الدروس التفاعلية/);
  assert.match(fJuniorText, /قيد التجهيز/);

  const mSenior = getOnboardingTourSteps('male', '1s');
  assert.equal(mSenior.length, 2);
  const mText = JSON.stringify(mSenior);
  assert.match(mText, /991 ES/);
  assert.match(mText, /ابقَ/);
});

test('sanitizeMathInput preserves colon for ratios like 3:4 and ١:٢', () => {
  assert.equal(sanitizeMathInput('٣:٤'), '٣:٤');
  assert.equal(sanitizeMathInput('1:2'), '1:2');
  assert.equal(sanitizeMathInput('س 3:4!'), '3:4');
});

test('formatCountdownAr formats clear Arabic days/hours/minutes/seconds', () => {
  assert.equal(formatCountdownAr(0), 'انتهى الموعد');
  assert.equal(formatCountdownAr((1 * 86400 + 19 * 3600 + 40 * 60) * 1000), 'يوم و١٩ ساعة و٤٠ دقيقة');
  assert.equal(formatCountdownAr((2 * 86400 + 3 * 3600) * 1000), 'يومان و٣ ساعات');
  assert.equal(formatCountdownAr((5 * 60 + 12) * 1000), '٥ دقائق و١٢ ثانية');
});

test('buildDoneScreenCopy omits photos claim when photoCount is 0 and avoids reserved XP wording', () => {
  const noPhotos = buildDoneScreenCopy({
    isCutoff: false,
    answeredCount: 2,
    totalCount: 20,
    photoCount: 0,
    cheatExitCount: 0,
    maxCheatExits: 3
  });
  assert.doesNotMatch(noPhotos.message, /صور الخطوات/);
  assert.match(noPhotos.message, /٢ من ٢٠ سؤال/);
  assert.doesNotMatch(noPhotos.shieldText, /محجوزة/);
  assert.match(noPhotos.shieldText, /فور مراجعة واعتماد/);

  const withPhotos = buildDoneScreenCopy({
    isCutoff: false,
    answeredCount: 15,
    totalCount: 20,
    photoCount: 3,
    cheatExitCount: 0,
    maxCheatExits: 3
  });
  assert.match(withPhotos.message, /٣ صور خطوات/);
});
