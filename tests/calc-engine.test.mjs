import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  evaluateExpression,
  formatExactRationalOrSurd,
  formatDms,
  numericDerivative,
  numericIntegral,
  solveScalarEquation,
  getInsertableScalar,
} from '../assets/core/calc-engine.js';

function assertApprox(actual, expected, eps = 1e-7, msg = '') {
  assert.ok(
    typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - expected) <= eps,
    `${msg ? msg + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
  );
}

test('COMP arithmetic, precedence, and exact fraction recovery', () => {
  const r1 = evaluateExpression('2 + 3 × 4', { deg: true });
  assert.equal(r1.ok, true);
  assert.equal(r1.value, 14);
  assert.equal(getInsertableScalar(r1), '14');

  const r2 = evaluateExpression('(1/2) + (1/3)', { deg: true });
  assert.equal(r2.ok, true);
  assertApprox(r2.value, 5 / 6, 1e-12);
  assert.ok(r2.exact);
  assert.equal(r2.exact.text, '5/6');
  assert.equal(getInsertableScalar(r2), '5/6');

  // Unary minus binds looser than exponentiation (-3^2 = -9, (-3)^2 = 9)
  assert.equal(evaluateExpression('-3^2').value, -9);
  assert.equal(evaluateExpression('(-3)^2').value, 9);
  assertApprox(evaluateExpression('2^-3').value, 0.125, 1e-12);
  assert.equal(evaluateExpression('2^3^2').value, 512);
  assert.equal(evaluateExpression('50%').value, 0.5);
  assert.equal(evaluateExpression('200 × 25%').value, 50);

  // Arabic numerals & decimal separator
  assert.equal(evaluateExpression('٢ + ٣ × ٤').value, 14);
  assertApprox(evaluateExpression('١٫٥ + ٢٫٥').value, 4, 1e-12);
});

test('Implicit multiplication, constants, Ans, PreAns, and variables', () => {
  const rPi = evaluateExpression('2π');
  assert.equal(rPi.ok, true);
  assertApprox(rPi.value, 2 * Math.PI, 1e-12);
  assert.equal(rPi.exact.text, '2π');

  const rDeg = evaluateExpression('3sin(30)', { deg: true });
  assert.equal(rDeg.ok, true);
  assertApprox(rDeg.value, 1.5, 1e-12);
  assert.equal(rDeg.exact.text, '3/2');

  const rRad = evaluateExpression('3sin(π/6)', { deg: false });
  assert.equal(rRad.ok, true);
  assertApprox(rRad.value, 1.5, 1e-12);

  assert.equal(evaluateExpression('(2+3)(4+1)').value, 25);

  const rAns = evaluateExpression('2Ans + PreAns', { ans: 7, preAns: 3 });
  assert.equal(rAns.ok, true);
  assert.equal(rAns.value, 17);

  const rVars = evaluateExpression('2A + B*C - X', { vars: { A: 5, B: 3, C: 4, X: 2 } });
  assert.equal(rVars.ok, true);
  assert.equal(rVars.value, 20);

  // Auto-closing trailing open parentheses like physical Casio
  const rAutoClose = evaluateExpression('3sin(30', { deg: true });
  assert.equal(rAutoClose.ok, true);
  assertApprox(rAutoClose.value, 1.5, 1e-12);
});

test('Roots, powers, logs, combinatorics, hyperbolic, DMS, Pol/Rec', () => {
  assert.equal(evaluateExpression('√(16)+∛(27)').value, 7);
  assert.equal(evaluateExpression('∛(-27)').value, -3);
  assert.equal(evaluateExpression('nthRoot(4, 81)').value, 3);
  assert.equal(evaluateExpression('3ⁿ√27').value, 3);
  assert.equal(evaluateExpression('3² + 2³ + 4⁻¹').value, 9 + 8 + 0.25);

  assertApprox(evaluateExpression('log(2, 8)').value, 3, 1e-12);
  assertApprox(evaluateExpression('log10(1000)').value, 3, 1e-12);
  assertApprox(evaluateExpression('log(100)').value, 2, 1e-12);
  assertApprox(evaluateExpression('ln(e^2)').value, 2, 1e-12);
  assertApprox(evaluateExpression('10^2 + e^0').value, 101, 1e-12);
  assert.equal(evaluateExpression('abs(-7.5)').value, 7.5);

  assert.equal(evaluateExpression('5!').value, 120);
  assert.equal(evaluateExpression('0!').value, 1);
  assert.equal(evaluateExpression('5P2').value, 20);
  assert.equal(evaluateExpression('5C2').value, 10);

  assert.equal(evaluateExpression('sinh(0)').value, 0);
  assert.equal(evaluateExpression('cosh(0)').value, 1);
  assert.equal(evaluateExpression('tanh(0)').value, 0);
  assert.equal(evaluateExpression('asinh(0)').value, 0);
  assert.equal(evaluateExpression('acosh(1)').value, 0);
  assert.equal(evaluateExpression('atanh(0)').value, 0);

  assertApprox(evaluateExpression('asin(0.5)', { deg: true }).value, 30, 1e-12);
  assertApprox(evaluateExpression('acos(0.5)', { deg: true }).value, 60, 1e-12);
  assertApprox(evaluateExpression('atan(1)', { deg: true }).value, 45, 1e-12);

  // DMS parsing and formatting
  assertApprox(evaluateExpression('12°30′0″').value, 12.5, 1e-12);
  assertApprox(evaluateExpression('-12°30′36″').value, -12.51, 1e-12);
  assert.equal(formatDms(12.5), '12° 30′ 0″');
  assert.equal(formatDms(-12.51), '-12° 30′ 36″');
  const dmsRes = evaluateExpression('dms(12.5)');
  assert.equal(dmsRes.ok, true);
  assert.equal(dmsRes.formatted, '12° 30′ 0″');
  assert.equal(getInsertableScalar(dmsRes), null);

  // Pol / Rec
  const pol = evaluateExpression('Pol(3, 4)', { deg: true });
  assert.equal(pol.ok, true);
  assertApprox(pol.value.r, 5, 1e-12);
  assertApprox(pol.value.theta, 53.13010235415598, 1e-9);
  assert.equal(pol.insertable, null);

  const rec = evaluateExpression('Rec(2, 60)', { deg: true });
  assert.equal(rec.ok, true);
  assertApprox(rec.value.x, 1, 1e-12);
  assertApprox(rec.value.y, Math.sqrt(3), 1e-12);
  assert.equal(rec.insertable, null);
});

test('formatExactRationalOrSurd recovers fractions, pi multiples, and single surds', () => {
  const f1 = formatExactRationalOrSurd(0.75);
  assert.ok(f1);
  assert.equal(f1.text, '3/4');
  assert.equal(f1.insertable, '3/4');
  assert.match(f1.html, /3/);
  assert.match(f1.html, /4/);

  const f2 = formatExactRationalOrSurd(Math.sqrt(8));
  assert.ok(f2);
  assert.equal(f2.text, '2√2');
  assert.equal(f2.insertable, '2√2');

  const f3 = formatExactRationalOrSurd(Math.PI / 6);
  assert.ok(f3);
  assert.equal(f3.text, 'π/6');
  assert.equal(f3.insertable, 'π/6');

  const f4 = formatExactRationalOrSurd(-Math.sqrt(12) / 2);
  assert.ok(f4);
  assert.equal(f4.text, '-√3');

  const f5 = formatExactRationalOrSurd(3 * Math.sqrt(5) / 10);
  assert.ok(f5);
  assert.equal(f5.text, '3√5/10');

  // Irrational non-matching and b > 500 return null
  assert.equal(formatExactRationalOrSurd(Math.E), null);
  assert.equal(formatExactRationalOrSurd(Math.sqrt(503)), null);
  assert.equal(formatExactRationalOrSurd(NaN), null);

  // Tiny nonzero values must not collapse to '0' or '-0'
  assert.equal(formatExactRationalOrSurd(5e-10), null);
  assert.equal(formatExactRationalOrSurd(-5e-10), null);
  const tinyPos = evaluateExpression('10^-10');
  assert.equal(tinyPos.ok, true);
  assert.equal(tinyPos.exact, null);
  assert.equal(tinyPos.insertable, '0.0000000001');
  assert.equal(getInsertableScalar(tinyPos), '0.0000000001');

  const tinyNeg = evaluateExpression('-10^-10');
  assert.equal(tinyNeg.ok, true);
  assert.equal(tinyNeg.exact, null);
  assert.equal(tinyNeg.insertable, '-0.0000000001');
  assert.equal(getInsertableScalar(tinyNeg), '-0.0000000001');

  assert.equal(formatExactRationalOrSurd(5e-11), null);
  assert.equal(formatExactRationalOrSurd(-5e-11), null);
  const tiny11 = evaluateExpression('-10^-11');
  assert.equal(tiny11.ok, true);
  assert.equal(tiny11.exact, null);
  assert.equal(tiny11.insertable, '-0.00000000001');
  assert.equal(getInsertableScalar(tiny11), '-0.00000000001');
});

test('Calculus (d/dx, integral) and SOLVE strictly honor Deg/Rad', () => {
  const d1 = numericDerivative('sin(x)', 90, { deg: true });
  assert.equal(d1.ok, true);
  assertApprox(d1.value, 0, 1e-9);

  const d2 = numericDerivative('sin(x)', 0, { deg: true });
  assert.equal(d2.ok, true);
  assertApprox(d2.value, Math.PI / 180, 1e-9);

  const d3 = numericDerivative('sin(x)', 0, { deg: false });
  assert.equal(d3.ok, true);
  assertApprox(d3.value, 1, 1e-9);

  const d4 = numericDerivative('x^3', 2, { deg: true });
  assert.equal(d4.ok, true);
  assertApprox(d4.value, 12, 1e-9);

  const int1 = numericIntegral('x^2', 0, 3, { deg: true });
  assert.equal(int1.ok, true);
  assertApprox(int1.value, 9, 1e-9);

  const intDeg = numericIntegral('cos(x)', 0, 90, { deg: true });
  assert.equal(intDeg.ok, true);
  assertApprox(intDeg.value, 180 / Math.PI, 1e-7);

  const s1 = solveScalarEquation('x^2 - 5*x + 6', 1.2, { deg: true });
  assert.equal(s1.ok, true);
  assertApprox(s1.value, 2, 1e-9);

  const s2 = solveScalarEquation('2*x + 1 = 9', 0, { deg: true });
  assert.equal(s2.ok, true);
  assertApprox(s2.value, 4, 1e-9);

  const sDeg = solveScalarEquation('sin(x) = 0.5', 25, { deg: true });
  assert.equal(sDeg.ok, true);
  assertApprox(sDeg.value, 30, 1e-8);

  // Zero-derivative starting guess fallback
  const sZeroDeriv = solveScalarEquation('x^2 - 4 = 0', 0, { deg: true });
  assert.equal(sZeroDeriv.ok, true);
  assertApprox(Math.abs(sZeroDeriv.value), 2, 1e-8);

  // Inline calculus syntax via evaluateExpression & token array
  const inlineD = evaluateExpression('d/dx(sin(x), 0)', { deg: false });
  assert.equal(inlineD.ok, true);
  assertApprox(inlineD.value, 1, 1e-9);

  const inlineInt = evaluateExpression('∫(x^2, 0, 3)', { deg: true });
  assert.equal(inlineInt.ok, true);
  assertApprox(inlineInt.value, 9, 1e-9);

  const arrEval = evaluateExpression(['2', '+', '3', '×', '4'], { deg: true });
  assert.equal(arrEval.ok, true);
  assert.equal(arrEval.value, 14);
});

test('Error handling (Math ERROR / Syntax ERROR) and getInsertableScalar guard', () => {
  const errDiv = evaluateExpression('1 / 0');
  assert.equal(errDiv.ok, false);
  assert.equal(errDiv.error, 'Math ERROR');
  assert.equal(getInsertableScalar(errDiv), null);

  const errTan = evaluateExpression('tan(90)', { deg: true });
  assert.equal(errTan.ok, false);
  assert.equal(errTan.error, 'Math ERROR');

  const errSqrt = evaluateExpression('√(-1)');
  assert.equal(errSqrt.ok, false);
  assert.equal(errSqrt.error, 'Math ERROR');

  const errLog = evaluateExpression('log(0)');
  assert.equal(errLog.ok, false);
  assert.equal(errLog.error, 'Math ERROR');

  const errFact = evaluateExpression('(-3)!');
  assert.equal(errFact.ok, false);
  assert.equal(errFact.error, 'Math ERROR');

  const errSyn = evaluateExpression('2 + * 3');
  assert.equal(errSyn.ok, false);
  assert.equal(errSyn.error, 'Syntax ERROR');

  const errEmpty = evaluateExpression('   ');
  assert.equal(errEmpty.ok, false);
  assert.equal(errEmpty.error, 'Syntax ERROR');

  const errParen = evaluateExpression('2 + 3)');
  assert.equal(errParen.ok, false);
  assert.equal(errParen.error, 'Syntax ERROR');

  // Unknown lowercase words must return Syntax ERROR (not silent 0)
  for (const badWord of ['add', 'bad', 'mad', 'fab', 'dad', '1+d/dx(x^2,3)']) {
    const rBad = evaluateExpression(badWord);
    assert.equal(rBad.ok, false, `expected failure for ${badWord}`);
    assert.equal(rBad.error, 'Syntax ERROR', `expected Syntax ERROR for ${badWord}`);
  }

  // solveScalarEquation preserves Syntax ERROR even when x=1 hits domain Math ERROR
  const errSolveSyn = solveScalarEquation('ln(x-5)+*2', 10, { deg: true });
  assert.equal(errSolveSyn.ok, false);
  assert.equal(errSolveSyn.error, 'Syntax ERROR');

  // getInsertableScalar guards
  assert.equal(getInsertableScalar(evaluateExpression('Pol(3, 4)')), null);
  assert.equal(getInsertableScalar(evaluateExpression('Rec(5, 30)')), null);
  assert.equal(getInsertableScalar({ ok: true, type: 'complex', value: { re: 1, im: 2 } }), null);
  assert.equal(getInsertableScalar({ ok: true, type: 'matrix', value: [[1, 0]] }), null);
  assert.equal(getInsertableScalar({ ok: true, type: 'vector', value: [1, 2, 3] }), null);
  assert.equal(getInsertableScalar({ ok: true, type: 'table', value: [] }), null);
  assert.equal(getInsertableScalar(evaluateExpression('3 / 4')), '3/4');
  assert.equal(getInsertableScalar({ ok: true, value: 0.75, exact: null, insertable: '0.75' }), '0.75');
  assert.equal(getInsertableScalar(evaluateExpression('1e25')), null);
});

test('ES2019 compatibility and zero eval/Function in calc-engine.js', () => {
  const src = fs.readFileSync(new URL('../assets/core/calc-engine.js', import.meta.url), 'utf8');
  assert.equal(/\?\./.test(src), false, 'optional chaining (?.) not allowed');
  assert.equal(/\?\?/.test(src), false, 'nullish coalescing (??) not allowed');
  assert.equal(/catch\s*\{/.test(src), false, 'optional catch binding not allowed');
  assert.equal(/\.matchAll\s*\(/.test(src), false, 'matchAll not allowed');
  assert.equal(/\d_\d/.test(src), false, 'numeric separators not allowed');
  assert.equal(/\beval\s*\(/.test(src), false, 'eval() forbidden');
  assert.equal(/\bnew\s+Function\b/.test(src), false, 'new Function forbidden');
});
