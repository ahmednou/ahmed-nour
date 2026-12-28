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
  evaluateComplexExpression,
  solveLinear2x2,
  solveLinear3x3,
  solveQuadraticExact,
  solveCubic,
  matrixOp,
  vectorOp,
  evaluateMatrixExpression,
  evaluateVectorExpression,
  buildFunctionTable,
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

test('CMPLX evaluateComplexExpression: arithmetic, i powers, polar, functions, and errors', () => {
  const c1 = evaluateComplexExpression('(1+i)(1-i)', { deg: true });
  assert.equal(c1.ok, true);
  assertApprox(c1.re, 2, 1e-12);
  assertApprox(c1.im, 0, 1e-12);
  assert.equal(c1.displayExact, '2');
  assert.equal(getInsertableScalar(c1), null);

  const cPow2 = evaluateComplexExpression('i^2');
  assert.equal(cPow2.ok, true);
  assertApprox(cPow2.re, -1, 1e-12);
  assertApprox(cPow2.im, 0, 1e-12);

  const cPow3 = evaluateComplexExpression('i^3');
  assert.equal(cPow3.ok, true);
  assertApprox(cPow3.re, 0, 1e-12);
  assertApprox(cPow3.im, -1, 1e-12);
  assert.equal(cPow3.displayExact, '-i');

  const cPowBig = evaluateComplexExpression('i^2025');
  assert.equal(cPowBig.ok, true);
  assertApprox(cPowBig.re, 0, 1e-12);
  assertApprox(cPowBig.im, 1, 1e-12);

  const cPowBin = evaluateComplexExpression('(1+i)^4');
  assert.equal(cPowBin.ok, true);
  assertApprox(cPowBin.re, -4, 1e-12);
  assertApprox(cPowBin.im, 0, 1e-12);

  const cDiv = evaluateComplexExpression('(3+4i)/(1-2i)', { deg: true });
  assert.equal(cDiv.ok, true);
  assertApprox(cDiv.re, -1, 1e-12);
  assertApprox(cDiv.im, 2, 1e-12);
  assert.equal(cDiv.displayExact, '-1+2i');

  // Polar entry & polarText in Deg and Rad
  const cPolDeg = evaluateComplexExpression('3+4i', { deg: true });
  assert.equal(cPolDeg.ok, true);
  assert.equal(cPolDeg.polarText, '5∠53.13010235°');

  const cPolarInDeg = evaluateComplexExpression('2∠60', { deg: true });
  assert.equal(cPolarInDeg.ok, true);
  assertApprox(cPolarInDeg.re, 1, 1e-12);
  assertApprox(cPolarInDeg.im, Math.sqrt(3), 1e-12);
  assert.equal(cPolarInDeg.displayExact, '1+√3i');

  const cPolarInRad = evaluateComplexExpression('2∠(π/3)', { deg: false });
  assert.equal(cPolarInRad.ok, true);
  assertApprox(cPolarInRad.re, 1, 1e-12);
  assertApprox(cPolarInRad.im, Math.sqrt(3), 1e-12);
  assert.equal(cPolarInRad.polarText.includes('°'), false);

  // conjg / Conjg, arg, abs, √(-9)
  const cConj = evaluateComplexExpression('Conjg(3-4i) + conjg(1+2i)');
  assert.equal(cConj.ok, true);
  assertApprox(cConj.re, 4, 1e-12);
  assertApprox(cConj.im, 2, 1e-12);

  const cArgDeg = evaluateComplexExpression('arg(1+i)', { deg: true });
  assert.equal(cArgDeg.ok, true);
  assertApprox(cArgDeg.re, 45, 1e-12);
  assertApprox(cArgDeg.im, 0, 1e-12);

  const cArgRad = evaluateComplexExpression('arg(1+i)', { deg: false });
  assert.equal(cArgRad.ok, true);
  assertApprox(cArgRad.re, Math.PI / 4, 1e-12);

  const cAbs = evaluateComplexExpression('abs(3+4i)');
  assert.equal(cAbs.ok, true);
  assertApprox(cAbs.re, 5, 1e-12);
  assertApprox(cAbs.im, 0, 1e-12);
  assert.equal(getInsertableScalar(cAbs), null);

  const cSqrtNeg = evaluateComplexExpression('√(-9)');
  assert.equal(cSqrtNeg.ok, true);
  assertApprox(cSqrtNeg.re, 0, 1e-12);
  assertApprox(cSqrtNeg.im, 3, 1e-12);

  // Errors
  assert.equal(evaluateComplexExpression('1/(0+0i)').error, 'Math ERROR');
  assert.equal(evaluateComplexExpression('arg(0)').error, 'Math ERROR');
  assert.equal(evaluateComplexExpression('2 + * i').error, 'Syntax ERROR');
  assert.equal(evaluateComplexExpression('').error, 'Syntax ERROR');
  // Ensure COMP mode still rejects 'i'
  assert.equal(evaluateExpression('2i').error, 'Syntax ERROR');
});

test('EQN linear 2x2 and 3x3 solvers handle unique, none, and infinite cases', () => {
  const s2 = solveLinear2x2(2, 1, 2, 1, 2, 2);
  assert.equal(s2.ok, true);
  assert.equal(s2.status, 'unique');
  assertApprox(s2.x, 2 / 3, 1e-12);
  assertApprox(s2.y, 2 / 3, 1e-12);
  assert.equal(s2.xExact, '2/3');
  assert.equal(s2.yExact, '2/3');
  assert.equal(getInsertableScalar(s2), null);

  const s2None = solveLinear2x2(1, 1, 2, 2, 2, 5);
  assert.equal(s2None.ok, true);
  assert.equal(s2None.status, 'none');

  const s2NoneZeroA = solveLinear2x2(0, 0, 3, 0, 0, 5);
  assert.equal(s2NoneZeroA.ok, true);
  assert.equal(s2NoneZeroA.status, 'none');

  const s2Inf = solveLinear2x2(1, 1, 2, 2, 2, 4);
  assert.equal(s2Inf.ok, true);
  assert.equal(s2Inf.status, 'infinite');

  const s3 = solveLinear3x3([
    [0, 1, 1, 3],
    [1, 0, 1, 4],
    [1, 1, 0, 5]
  ]);
  assert.equal(s3.ok, true);
  assert.equal(s3.status, 'unique');
  assertApprox(s3.x, 3, 1e-12);
  assertApprox(s3.y, 2, 1e-12);
  assertApprox(s3.z, 1, 1e-12);
  assert.equal(s3.xExact, '3');
  assert.equal(s3.yExact, '2');
  assert.equal(s3.zExact, '1');
  assert.equal(getInsertableScalar(s3), null);

  const s3Frac = solveLinear3x3([
    [2, 1, 0, 1],
    [0, 3, 1, 2],
    [1, 0, 2, 1]
  ]);
  assert.equal(s3Frac.ok, true);
  assert.equal(s3Frac.status, 'unique');
  assertApprox(2 * s3Frac.x + s3Frac.y, 1, 1e-10);
  assertApprox(3 * s3Frac.y + s3Frac.z, 2, 1e-10);
  assertApprox(s3Frac.x + 2 * s3Frac.z, 1, 1e-10);

  const s3None = solveLinear3x3([
    [1, 1, 1, 2],
    [2, 2, 2, 4],
    [1, 1, 1, 5]
  ]);
  assert.equal(s3None.ok, true);
  assert.equal(s3None.status, 'none');

  const s3Inf = solveLinear3x3([
    [1, 2, 3, 6],
    [2, 4, 6, 12],
    [1, -1, 0, 0]
  ]);
  assert.equal(s3Inf.ok, true);
  assert.equal(s3Inf.status, 'infinite');
});

test('EQN solveQuadraticExact: compound surds, complex roots, repeated root, vertex, irrational fallback', () => {
  const errA0 = solveQuadraticExact(0, 2, 1);
  assert.equal(errA0.ok, false);
  assert.equal(errA0.error, 'Math ERROR');

  // x^2 - 2x - 1 = 0 -> 1+√2, 1-√2
  const q1 = solveQuadraticExact(1, -2, -1);
  assert.equal(q1.ok, true);
  assert.equal(q1.roots.length, 2);
  assertApprox(q1.roots[0].re, 1 + Math.SQRT2, 1e-12);
  assertApprox(q1.roots[0].im, 0, 1e-12);
  assert.equal(q1.roots[0].exactText, '1+√2');
  assert.match(q1.roots[0].exactHtml, /calc-sqrt/);
  assertApprox(q1.roots[1].re, 1 - Math.SQRT2, 1e-12);
  assert.equal(q1.roots[1].exactText, '1-√2');
  assert.equal(q1.vertex.x, 1);
  assert.equal(q1.vertex.y, -2);
  assert.equal(q1.vertex.xExact, '1');
  assert.equal(q1.vertex.yExact, '-2');
  assert.equal(getInsertableScalar(q1), null);

  // x^2 + x + 1 = 0 -> (-1+√3i)/2, (-1-√3i)/2
  const q2 = solveQuadraticExact(1, 1, 1);
  assert.equal(q2.ok, true);
  assert.equal(q2.roots.length, 2);
  assertApprox(q2.roots[0].re, -0.5, 1e-12);
  assertApprox(q2.roots[0].im, Math.sqrt(3) / 2, 1e-12);
  assert.equal(q2.roots[0].exactText, '(-1+√3i)/2');
  assert.match(q2.roots[0].exactHtml, /calc-frac/);
  assert.match(q2.roots[0].exactHtml, /calc-sqrt/);
  assertApprox(q2.roots[1].re, -0.5, 1e-12);
  assertApprox(q2.roots[1].im, -Math.sqrt(3) / 2, 1e-12);
  assert.equal(q2.roots[1].exactText, '(-1-√3i)/2');
  assert.equal(q2.vertex.xExact, '-1/2');
  assert.equal(q2.vertex.yExact, '3/4');

  // Repeated root Δ = 0 returns 1 root
  const qRep = solveQuadraticExact(1, -4, 4);
  assert.equal(qRep.ok, true);
  assert.equal(qRep.roots.length, 1);
  assertApprox(qRep.roots[0].re, 2, 1e-12);
  assertApprox(qRep.roots[0].im, 0, 1e-12);
  assert.equal(qRep.roots[0].exactText, '2');

  // Rational roots
  const qRat = solveQuadraticExact(2, -5, 2);
  assert.equal(qRat.ok, true);
  assert.equal(qRat.roots.length, 2);
  assert.equal(qRat.roots[0].exactText, '2');
  assert.equal(qRat.roots[1].exactText, '1/2');

  // Irrational coefficients
  const qPi = solveQuadraticExact(1, -Math.PI, 0);
  assert.equal(qPi.ok, true);
  assert.equal(qPi.roots.length, 2);
  assertApprox(qPi.roots[0].re, Math.PI, 1e-12);
  assertApprox(qPi.roots[1].re, 0, 1e-12);

  // Negative leading coefficient matches exactText to numeric re order
  const qNegA = solveQuadraticExact(-1, 2, 1);
  assert.equal(qNegA.ok, true);
  assertApprox(qNegA.roots[0].re, 1 + Math.SQRT2, 1e-12);
  assert.equal(qNegA.roots[0].exactText, '1+√2');
  assertApprox(qNegA.roots[1].re, 1 - Math.SQRT2, 1e-12);
  assert.equal(qNegA.roots[1].exactText, '1-√2');

  const qNegAB0 = solveQuadraticExact(-1, 0, 2);
  assert.equal(qNegAB0.ok, true);
  assertApprox(qNegAB0.roots[0].re, Math.SQRT2, 1e-12);
  assert.equal(qNegAB0.roots[0].exactText, '√2');
  assertApprox(qNegAB0.roots[1].re, -Math.SQRT2, 1e-12);
  assert.equal(qNegAB0.roots[1].exactText, '-√2');

  // Rational roots with denominator > 10000 must not throw TypeError
  const qBigDen = solveQuadraticExact(997 / 1000, 1 / 13, 0);
  assert.equal(qBigDen.ok, true);
  assert.equal(qBigDen.roots.length, 2);
  assertApprox(qBigDen.roots[0].re, 0, 1e-12);
  assert.equal(qBigDen.roots[0].exactText, '0');
  assertApprox(qBigDen.roots[1].re, -1000 / 12961, 1e-12);
  assert.equal(qBigDen.roots[1].exactText, '-1000/12961');
});

test('EQN solveCubic: 3 distinct real roots via Vieta, complex conjugate pair, repeated roots', () => {
  assert.equal(solveCubic(0, 1, 2, 3).error, 'Math ERROR');

  // x^3 - 6x^2 + 11x - 6 = 0 -> 1, 2, 3 with zero bogus imaginary noise
  const c1 = solveCubic(1, -6, 11, -6);
  assert.equal(c1.ok, true);
  assert.equal(c1.roots.length, 3);
  const re1 = c1.roots.map((r) => r.re).sort((a, b) => a - b);
  assertApprox(re1[0], 1, 1e-11);
  assertApprox(re1[1], 2, 1e-11);
  assertApprox(re1[2], 3, 1e-11);
  for (const r of c1.roots) {
    assert.equal(r.im, 0);
  }
  assert.equal(getInsertableScalar(c1), null);

  // x^3 - 1 = 0 -> 1 and -1/2 ± (√3/2)i
  const c2 = solveCubic(1, 0, 0, -1);
  assert.equal(c2.ok, true);
  assert.equal(c2.roots.length, 3);
  const realRoot = c2.roots.find((r) => r.im === 0);
  assert.ok(realRoot);
  assertApprox(realRoot.re, 1, 1e-11);
  const compRoots = c2.roots.filter((r) => r.im !== 0).sort((a, b) => b.im - a.im);
  assert.equal(compRoots.length, 2);
  assertApprox(compRoots[0].re, -0.5, 1e-11);
  assertApprox(compRoots[0].im, Math.sqrt(3) / 2, 1e-11);
  assertApprox(compRoots[1].re, -0.5, 1e-11);
  assertApprox(compRoots[1].im, -Math.sqrt(3) / 2, 1e-11);

  // Repeated roots: (x-1)^2 (x+2) = x^3 - 3x + 2 = 0
  const cRep = solveCubic(1, 0, -3, 2);
  assert.equal(cRep.ok, true);
  const reRep = cRep.roots.map((r) => r.re).sort((a, b) => a - b);
  assertApprox(reRep[0], -2, 1e-9);
  assertApprox(reRep[1], 1, 1e-9);
  assertApprox(reRep[2], 1, 1e-9);

  // p === 0 with small q must not divide by zero or return NaN
  const cSmallQ = solveCubic(1, 0, 0, 1e-6);
  assert.equal(cSmallQ.ok, true);
  assert.equal(cSmallQ.roots.length, 3);
  for (const r of cSmallQ.roots) {
    assert.ok(Number.isFinite(r.re) && Number.isFinite(r.im));
  }
  const cSmallQReal = cSmallQ.roots.find((r) => r.im === 0);
  assert.ok(cSmallQReal);
  assertApprox(cSmallQReal.re, -0.01, 1e-11);

  const cNearTriple = solveCubic(1, -3, 3, -1.000001);
  assert.equal(cNearTriple.ok, true);
  assert.equal(cNearTriple.roots.length, 3);
  for (const r of cNearTriple.roots) {
    assert.ok(Number.isFinite(r.re) && Number.isFinite(r.im));
  }
  const cNearReal = cNearTriple.roots.find((r) => r.im === 0);
  assert.ok(cNearReal);
  assertApprox(cNearReal.re, 1.01, 1e-11);

  // Small-coefficient cubic with D > 0 must yield 1 real + 2 complex conjugates
  const cSmallCoeffs = solveCubic(1, 0, 1e-7, 1e-12);
  assert.equal(cSmallCoeffs.ok, true);
  assert.equal(cSmallCoeffs.roots.length, 3);
  const realSmall = cSmallCoeffs.roots.filter((r) => r.im === 0);
  const compSmall = cSmallCoeffs.roots.filter((r) => r.im !== 0);
  assert.equal(realSmall.length, 1);
  assert.equal(compSmall.length, 2);
  assertApprox(Math.pow(realSmall[0].re, 3) + 1e-7 * realSmall[0].re + 1e-12, 0, 1e-15);
});

test('MATRIX matrixOp: add, sub, mul, det, inv, trn, Dimension ERROR, Math ERROR', () => {
  const A = [[1, 2], [3, 4]];
  const B = [[5, 6], [7, 8]];
  assert.deepEqual(matrixOp('add', A, B).matrix, [[6, 8], [10, 12]]);
  assert.deepEqual(matrixOp('sub', B, A).matrix, [[4, 4], [4, 4]]);
  assert.deepEqual(matrixOp('mul', [[1, 2, 3], [4, 5, 6]], [[7, 8], [9, 10], [11, 12]]).matrix, [[58, 64], [139, 154]]);
  assert.deepEqual(matrixOp('trn', [[1, 2, 3], [4, 5, 6]]).matrix, [[1, 4], [2, 5], [3, 6]]);

  const det2 = matrixOp('det', A);
  assert.equal(det2.ok, true);
  assertApprox(det2.scalar, -2, 1e-12);
  assert.equal(det2.scalarExact, '-2');
  assert.equal(getInsertableScalar(det2), null);

  const inv2 = matrixOp('inv', A);
  assert.equal(inv2.ok, true);
  assertApprox(inv2.matrix[0][0], -2, 1e-12);
  assertApprox(inv2.matrix[0][1], 1, 1e-12);
  assertApprox(inv2.matrix[1][0], 1.5, 1e-12);
  assertApprox(inv2.matrix[1][1], -0.5, 1e-12);
  assert.equal(getInsertableScalar(inv2), null);

  const M3 = [[2, 1, 1], [1, 3, 2], [1, 0, 0]];
  const det3 = matrixOp('det', M3);
  assert.equal(det3.ok, true);
  assertApprox(det3.scalar, -1, 1e-12);
  const inv3 = matrixOp('inv', M3);
  assert.equal(inv3.ok, true);
  const prod = matrixOp('mul', M3, inv3.matrix);
  assertApprox(prod.matrix[0][0], 1, 1e-12);
  assertApprox(prod.matrix[1][1], 1, 1e-12);
  assertApprox(prod.matrix[2][2], 1, 1e-12);
  assertApprox(prod.matrix[0][1], 0, 1e-12);

  // Dimension ERROR & Math ERROR
  assert.equal(matrixOp('add', [[1, 2]], [[1], [2]]).error, 'Dimension ERROR');
  assert.equal(matrixOp('mul', [[1, 2]], [[1, 2]]).error, 'Dimension ERROR');
  assert.equal(matrixOp('det', [[1, 2, 3], [4, 5, 6]]).error, 'Dimension ERROR');
  assert.equal(matrixOp('inv', [[1, 2, 3], [4, 5, 6]]).error, 'Dimension ERROR');
  assert.equal(matrixOp('add', [[1, 2, 3, 4]], [[1, 2, 3, 4]]).error, 'Dimension ERROR');
  assert.equal(matrixOp('inv', [[1, 2], [2, 4]]).error, 'Math ERROR');
});

test('VECTOR vectorOp: add, sub, dot, cross, abs, and Dimension ERROR', () => {
  assert.deepEqual(vectorOp('add', [1, 2, 3], [4, 5, 6]).vector, [5, 7, 9]);
  assert.deepEqual(vectorOp('sub', [4, 5], [1, 2]).vector, [3, 3]);

  const dot = vectorOp('dot', [1, 2, 3], [4, -5, 6]);
  assert.equal(dot.ok, true);
  assert.equal(dot.scalar, 12);
  assert.equal(dot.scalarExact, '12');
  assert.equal(getInsertableScalar(dot), null);

  const cross = vectorOp('cross', [1, 0, 0], [0, 1, 0]);
  assert.equal(cross.ok, true);
  assert.deepEqual(cross.vector, [0, 0, 1]);
  assert.equal(getInsertableScalar(cross), null);

  const absV = vectorOp('abs', [3, 4]);
  assert.equal(absV.ok, true);
  assert.equal(absV.scalar, 5);
  assert.equal(absV.scalarExact, '5');

  assert.equal(vectorOp('add', [1, 2], [1, 2, 3]).error, 'Dimension ERROR');
  assert.equal(vectorOp('cross', [1, 2], [3, 4]).error, 'Dimension ERROR');
  assert.equal(vectorOp('abs', [1]).error, 'Dimension ERROR');
  assert.equal(vectorOp('abs', [1, 2, 3, 4]).error, 'Dimension ERROR');
});

test('TABLE buildFunctionTable: rows, domain Math ERROR per row, max 61 cap, Range & Syntax ERROR', () => {
  const t1 = buildFunctionTable('x^2 + 1', -2, 2, 1);
  assert.equal(t1.ok, true);
  assert.equal(t1.rows.length, 5);
  assert.deepEqual(t1.rows.map((r) => r.y), [5, 2, 1, 2, 5]);
  assert.equal(getInsertableScalar(t1), null);

  // Fractional step without cumulative drift
  const tFrac = buildFunctionTable('2x', 0, 0.3, 0.1);
  assert.equal(tFrac.ok, true);
  assert.equal(tFrac.rows.length, 4);
  assert.deepEqual(tFrac.rows.map((r) => r.x), [0, 0.1, 0.2, 0.3]);

  // Domain error on single row does not fail table
  const tDom = buildFunctionTable('1/x', -1, 1, 1);
  assert.equal(tDom.ok, true);
  assert.equal(tDom.rows.length, 3);
  assert.equal(tDom.rows[0].y, -1);
  assert.equal(tDom.rows[1].y, null);
  assert.equal(tDom.rows[1].error, 'Math ERROR');
  assert.equal(tDom.rows[2].y, 1);

  // Exactly 61 rows allowed; 62 rejected with Range ERROR
  const t61 = buildFunctionTable('x', 0, 6, 0.1);
  assert.equal(t61.ok, true);
  assert.equal(t61.rows.length, 61);

  const t62 = buildFunctionTable('x', 0, 6.1, 0.1);
  assert.equal(t62.ok, false);
  assert.equal(t62.error, 'Range ERROR');

  // Negative step descending table
  const tDesc = buildFunctionTable('x^2', 2, -2, -2);
  assert.equal(tDesc.ok, true);
  assert.deepEqual(tDesc.rows.map((r) => r.x), [2, 0, -2]);
  assert.deepEqual(tDesc.rows.map((r) => r.y), [4, 0, 4]);

  assert.equal(buildFunctionTable('x', 0, 5, 0).error, 'Range ERROR');
  assert.equal(buildFunctionTable('x', 5, 0, 1).error, 'Range ERROR');
  assert.equal(buildFunctionTable('x + * 2', 0, 2, 1).error, 'Syntax ERROR');
});

test('MATRIX & VECTOR chained expression evaluators (scalar mul, precedence, nested det/Trn/inv/Dot/abs)', () => {
  const mats = {
    MatA: [[1, 2], [3, 4]],
    MatB: [[2, 0], [1, 2]],
    MatC: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    MatAns: [[10, 0], [0, 10]]
  };
  const getM = (nm) => mats[nm] || null;

  assert.equal(evaluateMatrixExpression('det(MatA)', getM).scalar, -2);
  assert.deepEqual(evaluateMatrixExpression('Trn(MatA)', getM).matrix, [[1, 3], [2, 4]]);
  assert.deepEqual(evaluateMatrixExpression('2 * MatA + MatB', getM).matrix, [[4, 4], [7, 10]]);
  assert.deepEqual(evaluateMatrixExpression('2MatA - MatB', getM).matrix, [[0, 4], [5, 6]]);
  assert.equal(evaluateMatrixExpression('det(MatA * MatB)', getM).scalar, -8);
  assert.deepEqual(evaluateMatrixExpression('MatB^-1', getM).matrix, [[0.5, 0], [-0.25, 0.5]]);
  assert.deepEqual(evaluateMatrixExpression('MatAns + MatB', getM).matrix, [[12, 0], [1, 12]]);
  assert.equal(evaluateMatrixExpression('MatA + MatC', getM).error, 'Dimension ERROR');
  assert.equal(evaluateMatrixExpression('det(MatA +)', getM).error, 'Syntax ERROR');

  const vcts = {
    VctA: [1, 0, 0],
    VctB: [0, 1, 0],
    VctC: [3, 4],
    VctAns: [0, 0, 5]
  };
  const getV = (nm) => vcts[nm] || null;

  assert.deepEqual(evaluateVectorExpression('2 * VctA + 3 * VctB', getV).vector, [2, 3, 0]);
  assert.equal(evaluateVectorExpression('VctA Dot VctB', getV).scalar, 0);
  assert.deepEqual(evaluateVectorExpression('VctA * VctB', getV).vector, [0, 0, 1]);
  assert.equal(evaluateVectorExpression('abs(VctC)', getV).scalar, 5);
  assert.equal(evaluateVectorExpression('VctAns Dot (VctA * VctB)', getV).scalar, 5);
  assert.equal(evaluateVectorExpression('VctA + VctC', getV).error, 'Dimension ERROR');
  assert.equal(evaluateVectorExpression('VctA Dot', getV).error, 'Syntax ERROR');
});
