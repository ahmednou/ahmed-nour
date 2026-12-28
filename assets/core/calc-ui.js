// Pure ES2019 Casio fx-991ES PLUS UI widget (COMP, CMPLX, EQN, MATRIX, VECTOR, TABLE).
// Zero external dependencies; never uses dynamic code execution.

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
  buildFunctionTable
} from './calc-engine.js?v=20261227a';

function ltrIso(text) {
  return '<span dir="ltr" style="unicode-bidi:isolate;">' + escapeHtml(text) + '</span>';
}

var VAR_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

var MODE_LIST = [
  { id: 'COMP', num: '1', label: '1: COMP', descAr: 'الحساب والتفاضل والمعادلات' },
  { id: 'CMPLX', num: '2', label: '2: CMPLX', descAr: 'الأعداد المركبة' },
  { id: 'EQN', num: '3', label: '3: EQN', descAr: 'حل المعادلات' },
  { id: 'MATRIX', num: '4', label: '4: MATRIX', descAr: 'المصفوفات حتى ٣×٣' },
  { id: 'VECTOR', num: '5', label: '5: VECTOR', descAr: 'المتجهات ' + ltrIso('2D') + ' و ' + ltrIso('3D') },
  { id: 'TABLE', num: '6', label: '6: TABLE', descAr: 'جدول دالة ' + ltrIso('f(x)') }
];

var SCI_KEYS = [
  // Row 1
  {
    id: 'calc', label: 'CALC', shiftLbl: 'SOLVE', alphaLbl: '=',
    primary: { action: 'open-calc' },
    shift: { action: 'open-solve' },
    alpha: { token: '=' }
  },
  {
    id: 'integral', label: '∫dx', shiftLbl: 'd/dx', alphaLbl: ',',
    primary: { action: 'open-integral' },
    shift: { action: 'open-deriv' },
    alpha: { token: ',' }
  },
  {
    id: 'xinv', label: 'x⁻¹', shiftLbl: 'x!', alphaLbl: 'Pre',
    primary: { token: '^-1' },
    shift: { token: '!' },
    alpha: { token: 'PreAns' }
  },
  {
    id: 'frac', label: 'a/b', shiftLbl: 'ˣ√', alphaLbl: '',
    primary: { token: '/' },
    shift: { token: 'ⁿ√' },
    alpha: null
  },
  {
    id: 'sqrt', label: '√', shiftLbl: '∛', alphaLbl: '',
    primary: { token: '√(' },
    shift: { token: '∛(' },
    alpha: null
  },
  {
    id: 'sq', label: 'x²', shiftLbl: 'x³', alphaLbl: '',
    primary: { token: '^2' },
    shift: { token: '^3' },
    alpha: null
  },
  // Row 2
  {
    id: 'pow', label: 'xⁿ', shiftLbl: 'Pol', alphaLbl: '∠',
    primary: { token: '^' },
    shift: { token: 'Pol(' },
    alpha: { token: '∠' }
  },
  {
    id: 'log', label: 'log', shiftLbl: '10ˣ', alphaLbl: 'logₐ',
    primary: { token: 'log(' },
    shift: { tokens: ['1', '0', '^'] },
    alpha: { action: 'insert-logab' }
  },
  {
    id: 'ln', label: 'ln', shiftLbl: 'eˣ', alphaLbl: 'e',
    primary: { token: 'ln(' },
    shift: { token: 'exp(' },
    alpha: { token: 'e' }
  },
  {
    id: 'npr', label: 'nPr', shiftLbl: 'nCr', alphaLbl: 'Cnjg',
    primary: { token: 'nPr' },
    shift: { token: 'nCr' },
    alpha: { token: 'Conjg(' }
  },
  {
    id: 'abs', label: 'Abs', shiftLbl: 'Rec', alphaLbl: 'arg',
    primary: { token: 'abs(' },
    shift: { token: 'Rec(' },
    alpha: { token: 'arg(' }
  },
  {
    id: 'eng', label: 'ENG', shiftLbl: '←ENG', alphaLbl: 'i',
    primary: { action: 'eng-or-i' },
    shift: { action: 'eng-back' },
    alpha: { token: 'i' }
  },
  // Row 3
  {
    id: 'neg', label: '(-)', shiftLbl: '∠', alphaLbl: 'A',
    primary: { token: '-' },
    shift: { token: '∠' },
    alpha: { token: 'A' },
    varName: 'A'
  },
  {
    id: 'dms', label: '°′″', shiftLbl: '←DMS', alphaLbl: 'B',
    primary: { action: 'dms' },
    shift: { action: 'dms-force' },
    alpha: { token: 'B' },
    varName: 'B'
  },
  {
    id: 'hyp', label: 'hyp', shiftLbl: 'hyp⁻¹', alphaLbl: 'C',
    primary: { action: 'toggle-hyp' },
    shift: { action: 'toggle-hyp-inv' },
    alpha: { token: 'C' },
    varName: 'C'
  },
  {
    id: 'sin', label: 'sin', shiftLbl: 'sin⁻¹', alphaLbl: 'D',
    primary: { trig: 'sin' },
    shift: { trig: 'asin' },
    alpha: { token: 'D' },
    varName: 'D'
  },
  {
    id: 'cos', label: 'cos', shiftLbl: 'cos⁻¹', alphaLbl: 'E',
    primary: { trig: 'cos' },
    shift: { trig: 'acos' },
    alpha: { token: 'E' },
    varName: 'E'
  },
  {
    id: 'tan', label: 'tan', shiftLbl: 'tan⁻¹', alphaLbl: 'F',
    primary: { trig: 'tan' },
    shift: { trig: 'atan' },
    alpha: { token: 'F' },
    varName: 'F'
  },
  // Row 4
  {
    id: 'sto_rcl', label: 'RCL', shiftLbl: 'STO', alphaLbl: '',
    primary: { action: 'toggle-rcl' },
    shift: { action: 'toggle-sto' },
    alpha: null
  },
  {
    id: 'logab', label: 'logₐb', shiftLbl: 'x!', alphaLbl: '',
    primary: { action: 'insert-logab' },
    shift: { token: '!' },
    alpha: null
  },
  {
    id: 'lparen', label: '(', shiftLbl: '', alphaLbl: '',
    primary: { token: '(' },
    shift: { token: '(' },
    alpha: null
  },
  {
    id: 'rparen', label: ')', shiftLbl: ',', alphaLbl: 'X',
    primary: { token: ')' },
    shift: { token: ',' },
    alpha: { token: 'X' },
    varName: 'X'
  },
  {
    id: 'sd', label: 'S⇔D', shiftLbl: '', alphaLbl: 'Y',
    primary: { action: 'toggle-sd' },
    shift: { action: 'toggle-sd' },
    alpha: { token: 'Y' },
    varName: 'Y'
  },
  {
    id: 'mplus', label: 'M+', shiftLbl: 'M−', alphaLbl: 'M',
    primary: { action: 'm-plus' },
    shift: { action: 'm-minus' },
    alpha: { token: 'M' },
    varName: 'M'
  }
];

var NUM_KEYS = [
  // Row 1
  { id: '7', label: '7', cls: 'is-num', primary: { token: '7' } },
  { id: '8', label: '8', cls: 'is-num', primary: { token: '8' } },
  { id: '9', label: '9', cls: 'is-num', primary: { token: '9' } },
  { id: 'del', label: 'DEL', cls: 'is-delac', shiftLbl: '', primary: { action: 'del' }, shift: { action: 'del' } },
  { id: 'ac', label: 'AC', cls: 'is-delac', shiftLbl: 'OFF', primary: { action: 'ac' }, shift: { action: 'off' } },
  // Row 2
  { id: '4', label: '4', cls: 'is-num', primary: { token: '4' } },
  { id: '5', label: '5', cls: 'is-num', primary: { token: '5' } },
  { id: '6', label: '6', cls: 'is-num', primary: { token: '6' } },
  { id: 'mul', label: '×', cls: 'is-op', primary: { token: '*' } },
  { id: 'div', label: '÷', cls: 'is-op', primary: { token: '÷' } },
  // Row 3
  { id: '1', label: '1', cls: 'is-num', primary: { token: '1' } },
  { id: '2', label: '2', cls: 'is-num', shiftLbl: 'CMPLX', primary: { token: '2' }, shift: { action: 'cmplx-cycle' } },
  { id: '3', label: '3', cls: 'is-num', primary: { token: '3' } },
  { id: 'add', label: '+', cls: 'is-op', primary: { token: '+' } },
  { id: 'sub', label: '−', cls: 'is-op', primary: { token: '-' } },
  // Row 4
  { id: '0', label: '0', cls: 'is-num', shiftLbl: 'PreAns', primary: { token: '0' }, shift: { token: 'PreAns' } },
  { id: 'dot', label: '.', cls: 'is-num', primary: { token: '.' } },
  { id: 'exp10', label: '×10ˣ', cls: 'is-num', shiftLbl: 'π', alphaLbl: 'e', primary: { tokens: ['*', '1', '0', '^'] }, shift: { token: 'π' }, alpha: { token: 'e' } },
  { id: 'ans', label: 'Ans', cls: 'is-op', shiftLbl: '%', primary: { token: 'Ans' }, shift: { token: '%' } },
  { id: 'eq', label: '=', cls: 'is-equals', primary: { action: 'equals' }, shift: { action: 'equals' } }
];

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumCompact(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'Error';
  if (Math.abs(n) < 1e-12) return '0';
  var r = Number(n.toPrecision(10));
  var s = String(r);
  if (s.indexOf('e') === -1 && s.indexOf('E') === -1) return s;
  if (Math.abs(r) >= 1e-9 && Math.abs(r) < 1e12) {
    return r.toFixed(10).replace(/\.?0+$/, '');
  }
  return s;
}

function formatEngNotation(val, stepOffset) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) < 1e-12) return '0×10^0';
  var sign = val < 0 ? '-' : '';
  var absVal = Math.abs(val);
  var exp3 = Math.floor(Math.log10(absVal) / 3) * 3;
  var mant = absVal / Math.pow(10, exp3);
  if (mant >= 1000) {
    mant /= 1000;
    exp3 += 3;
  }
  var offset = typeof stepOffset === 'number' ? stepOffset : 0;
  if (offset !== 0) {
    exp3 += offset;
    mant = absVal / Math.pow(10, exp3);
  }
  var mantStr = Number(mant.toPrecision(9)).toString();
  return sign + mantStr + '×10^' + String(exp3);
}

function buildDefaultState() {
  return {
    mode: 'COMP',
    deg: true,
    shift: false,
    alpha: false,
    hypMode: null, // null | 'hyp' | 'inv'
    stoPending: false,
    rclOpen: false,
    modeMenuOpen: false,
    activeDrawer: null, // null | 'calc' | 'deriv' | 'integral' | 'solve'
    renderedDrawerKey: '',
    drawerDrafts: {
      derivExpr: 'sin(x)',
      derivX: '90',
      intExpr: 'x^2',
      intA: '0',
      intB: '3',
      solveEq: '2*X-6=0',
      solveX0: '0',
      calcVars: {}
    },
    lastEvalKind: null,
    lastRawDeriv: { expr: 'sin(x)', x: '90' },
    lastRawIntegral: { expr: 'x^2', a: '0', b: '3' },
    lastRawSolve: { eq: '2*X-6=0', x0: '0' },
    tokens: [],
    cursor: 0,
    justEvaluated: false,
    displayMode: 'exact', // 'exact' | 'dec' | 'dms' | 'eng' | 'polar'
    engExpOffset: 0,
    lastResult: null,
    ans: 0,
    preAns: 0,
    complexAns: { re: 0, im: 0 },
    complexPreAns: { re: 0, im: 0 },
    vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0 },
    history: [],
    historyIdx: -1,
    statusNote: '',
    // EQN state
    eqnType: 'quad', // 'linear2' | 'linear3' | 'quad' | 'cubic'
    eqnExact: true,
    eqnResult: null,
    eqnInputs: {
      linear2: ['2', '1', '5', '1', '-1', '1'],
      linear3: ['1', '1', '1', '6', '2', '-1', '1', '3', '1', '2', '-1', '2'],
      quad: ['1', '-2', '-1'],
      cubic: ['1', '-6', '11', '-6']
    },
    // MATRIX state
    matActive: 'A',
    matLeft: 'A',
    matRight: 'B',
    matExact: true,
    matResult: null,
    matDims: {
      A: { rows: 2, cols: 2 },
      B: { rows: 2, cols: 2 },
      C: { rows: 2, cols: 2 }
    },
    matrices: {
      A: [['1', '2', '0'], ['3', '4', '0'], ['0', '0', '1']],
      B: [['5', '6', '0'], ['7', '8', '0'], ['0', '0', '1']],
      C: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']]
    },
    // VECTOR state
    vctActive: 'A',
    vctLeft: 'A',
    vctRight: 'B',
    vctExact: true,
    vctResult: null,
    vctDims: { A: 3, B: 3, C: 3 },
    vectors: {
      A: ['1', '0', '0'],
      B: ['0', '1', '0'],
      C: ['0', '0', '0']
    },
    // TABLE state
    tableInputs: { expr: 'x^2+1', start: '0', end: '2', step: '1' },
    tableResult: null
  };
}

function isSimpleOperandToken(tok) {
  if (!tok) return false;
  if (/^[0-9.]+$/.test(tok)) return true;
  if (tok === 'π' || tok === 'e' || tok === 'Ans' || tok === 'PreAns' || tok === 'i') return true;
  if (/^[A-FXYMx]$/.test(tok)) return true;
  return false;
}

function isPostfixToken(tok) {
  return tok === '^2' || tok === '^3' || tok === '^-1' || tok === '!' || tok === '%';
}

function findLeftOperandRange(tokens, slashIdx) {
  var end = slashIdx - 1;
  if (end < 0) return null;
  var coreEnd = end;
  while (coreEnd >= 0 && isPostfixToken(tokens[coreEnd])) {
    coreEnd -= 1;
  }
  if (coreEnd < 0) return null;

  if (tokens[coreEnd] === ')') {
    var depth = 0;
    for (var i = coreEnd; i >= 0; i -= 1) {
      if (tokens[i] === ')') depth += 1;
      else if (tokens[i] === '(' || tokens[i].slice(-1) === '(') {
        depth -= 1;
        if (depth === 0) {
          var stripOuter = coreEnd === end && tokens[i] === '(';
          var groupStart = i;
          // Also include base^exponent chain if this group was an exponent, e.g. 2^(1+1)
          if (groupStart >= 2 && tokens[groupStart - 1] === '^') {
            var baseLeft = findLeftOperandRange(tokens, groupStart - 1);
            if (baseLeft) {
              return { start: baseLeft.start, end: end, innerStart: baseLeft.start, innerEnd: end };
            }
          }
          return {
            start: groupStart,
            end: end,
            innerStart: stripOuter ? groupStart + 1 : groupStart,
            innerEnd: stripOuter ? coreEnd - 1 : end
          };
        }
      }
    }
    return null;
  }

  if (!isSimpleOperandToken(tokens[coreEnd])) return null;
  var s = coreEnd;
  while (s > 0 && isSimpleOperandToken(tokens[s - 1])) {
    s -= 1;
  }
  if (s > 0 && tokens[s - 1] === '-' && (s - 1 === 0 || tokens[s - 2] === '(' || tokens[s - 2] === '+' || tokens[s - 2] === '-' || tokens[s - 2] === '*' || tokens[s - 2] === '÷' || tokens[s - 2] === '^')) {
    s -= 1;
  }
  if (s >= 2 && tokens[s - 1] === '^') {
    var leftBase = findLeftOperandRange(tokens, s - 1);
    if (leftBase) {
      return { start: leftBase.start, end: end, innerStart: leftBase.start, innerEnd: end };
    }
  }
  return { start: s, end: end, innerStart: s, innerEnd: end };
}

function findRightGroupOrAtom(tokens, start) {
  if (start >= tokens.length) return null;
  var coreEnd = start;
  var stripOuter = false;
  if (tokens[start] === '(' || tokens[start].slice(-1) === '(') {
    var depth = 0;
    coreEnd = tokens.length - 1;
    for (var i = start; i < tokens.length; i += 1) {
      if (tokens[i] === '(' || tokens[i].slice(-1) === '(') depth += 1;
      else if (tokens[i] === ')') {
        depth -= 1;
        if (depth === 0) {
          coreEnd = i;
          stripOuter = tokens[start] === '(';
          break;
        }
      }
    }
  } else {
    if (tokens[coreEnd] === '-' && coreEnd + 1 < tokens.length) coreEnd += 1;
    while (coreEnd + 1 < tokens.length && isSimpleOperandToken(tokens[coreEnd + 1])) {
      coreEnd += 1;
    }
  }
  var end = coreEnd;
  while (end + 1 < tokens.length && isPostfixToken(tokens[end + 1])) {
    end += 1;
  }
  if (end + 1 < tokens.length && tokens[end + 1] === '^' && end + 2 < tokens.length) {
    var expTail = findRightGroupOrAtom(tokens, end + 2);
    if (expTail) {
      return { start: start, end: expTail.end, innerStart: start, innerEnd: expTail.end };
    }
  }
  var canStrip = stripOuter && end === coreEnd;
  return {
    start: start,
    end: end,
    innerStart: canStrip ? start + 1 : start,
    innerEnd: canStrip ? coreEnd - 1 : end
  };
}

function findRightOperandRange(tokens, slashIdx) {
  var start = slashIdx + 1;
  if (start >= tokens.length) {
    return { start: start, end: slashIdx, innerStart: start, innerEnd: slashIdx, empty: true };
  }
  var res = findRightGroupOrAtom(tokens, start);
  return {
    start: res.start,
    end: res.end,
    innerStart: res.innerStart,
    innerEnd: res.innerEnd,
    empty: false
  };
}

function renderSingleTokenHtml(tok) {
  if (tok === '*') return '×';
  if (tok === '^2') return '<sup>2</sup>';
  if (tok === '^3') return '<sup>3</sup>';
  if (tok === '^-1') return '<sup>-1</sup>';
  if (tok === 'nPr') return '<span class="calc-op-comb">P</span>';
  if (tok === 'nCr') return '<span class="calc-op-comb">C</span>';
  if (tok === 'ⁿ√') return '<sup>x</sup>√';
  if (tok === 'asin(') return 'sin<sup>-1</sup>(';
  if (tok === 'acos(') return 'cos<sup>-1</sup>(';
  if (tok === 'atan(') return 'tan<sup>-1</sup>(';
  if (tok === 'asinh(') return 'sinh<sup>-1</sup>(';
  if (tok === 'acosh(') return 'cosh<sup>-1</sup>(';
  if (tok === 'atanh(') return 'tanh<sup>-1</sup>(';
  if (tok === 'exp(') return 'e^(';
  return escapeHtml(tok);
}

function renderRangeWithCursor(tokens, fromIdx, toIdx, cursor) {
  var html = '';
  for (var i = fromIdx; i <= toIdx; i += 1) {
    if (cursor === i) {
      html += '<span class="calc-991-cursor" aria-hidden="true"></span>';
    }
    if (tokens[i] === '√(') {
      // Find matching ')' inside [i+1..toIdx]
      var depth = 1;
      var closeIdx = -1;
      for (var k = i + 1; k <= toIdx; k += 1) {
        if (tokens[k] === '(' || tokens[k].slice(-1) === '(') depth += 1;
        else if (tokens[k] === ')') {
          depth -= 1;
          if (depth === 0) {
            closeIdx = k;
            break;
          }
        }
      }
      if (closeIdx !== -1) {
        var radHtml = renderRangeWithCursor(tokens, i + 1, closeIdx - 1, cursor);
        if (cursor === closeIdx) radHtml += '<span class="calc-991-cursor" aria-hidden="true"></span>';
        html += '<span class="calc-sqrt"><span class="calc-sqrt-sym">√</span><span class="calc-radicand">' + (radHtml || '&nbsp;') + '</span></span>';
        i = closeIdx;
        continue;
      }
    }
    if (tokens[i] === '^' && i + 1 <= toIdx) {
      var nextTok = tokens[i + 1];
      if (nextTok === '(') {
        var d2 = 1;
        var closePow = -1;
        for (var p = i + 2; p <= toIdx; p += 1) {
          if (tokens[p] === '(' || tokens[p].slice(-1) === '(') d2 += 1;
          else if (tokens[p] === ')') {
            d2 -= 1;
            if (d2 === 0) {
              closePow = p;
              break;
            }
          }
        }
        if (closePow !== -1) {
          var supHtml = renderRangeWithCursor(tokens, i + 2, closePow - 1, cursor);
          if (cursor === closePow) supHtml += '<span class="calc-991-cursor" aria-hidden="true"></span>';
          html += '<sup>' + (supHtml || '&nbsp;') + '</sup>';
          i = closePow;
          continue;
        }
      } else if (isSimpleOperandToken(nextTok)) {
        var sExp = i + 1;
        while (sExp + 1 <= toIdx && isSimpleOperandToken(tokens[sExp + 1])) {
          sExp += 1;
        }
        var expHtml = renderRangeWithCursor(tokens, i + 1, sExp, cursor);
        if (cursor === sExp + 1) {
          // Cursor placed right after exponent will be emitted on next token or end
        }
        html += '<sup>' + expHtml + '</sup>';
        i = sExp;
        continue;
      }
    }
    html += renderSingleTokenHtml(tokens[i]);
  }
  return html;
}

function renderTokensNaturalHtml(tokens, cursor) {
  if (!tokens || tokens.length === 0) {
    return '<span class="calc-991-cursor" aria-hidden="true"></span>';
  }
  var html = '';
  var i = 0;
  while (i < tokens.length) {
    // Check if upcoming token cluster forms a stacked fraction around '/'
    var foundSlash = -1;
    for (var s = i; s < tokens.length; s += 1) {
      if (tokens[s] === '/') {
        var leftR = findLeftOperandRange(tokens, s);
        if (leftR && leftR.start >= i) {
          if (leftR.start === i) {
            foundSlash = s;
          }
          break;
        }
      }
    }

    if (foundSlash !== -1) {
      var lRange = findLeftOperandRange(tokens, foundSlash);
      var rRange = findRightOperandRange(tokens, foundSlash);
      if (lRange && rRange) {
        var numHtml = renderRangeWithCursor(tokens, lRange.innerStart, lRange.innerEnd, cursor);
        if (cursor === foundSlash) numHtml += '<span class="calc-991-cursor" aria-hidden="true"></span>';
        var denHtml = '';
        if (!rRange.empty) {
          denHtml = renderRangeWithCursor(tokens, rRange.innerStart, rRange.innerEnd, cursor);
          if (cursor === rRange.end + 1) {
            // Cursor after fraction sits outside the fraction bar
          }
        } else if (cursor === foundSlash + 1) {
          denHtml = '<span class="calc-991-cursor" aria-hidden="true"></span>';
        }
        html += '<span class="calc-frac"><span class="calc-num">' + (numHtml || '&nbsp;') + '</span><span class="calc-den">' + (denHtml || '&nbsp;') + '</span></span>';
        i = rRange.empty ? foundSlash + 1 : rRange.end + 1;
        continue;
      }
    }

    if (cursor === i) {
      html += '<span class="calc-991-cursor" aria-hidden="true"></span>';
    }

    if (tokens[i] === '√(') {
      var depth = 1;
      var closeIdx = -1;
      for (var k = i + 1; k < tokens.length; k += 1) {
        if (tokens[k] === '(' || tokens[k].slice(-1) === '(') depth += 1;
        else if (tokens[k] === ')') {
          depth -= 1;
          if (depth === 0) {
            closeIdx = k;
            break;
          }
        }
      }
      if (closeIdx !== -1) {
        var radHtml = renderRangeWithCursor(tokens, i + 1, closeIdx - 1, cursor);
        if (cursor === closeIdx) radHtml += '<span class="calc-991-cursor" aria-hidden="true"></span>';
        html += '<span class="calc-sqrt"><span class="calc-sqrt-sym">√</span><span class="calc-radicand">' + (radHtml || '&nbsp;') + '</span></span>';
        i = closeIdx + 1;
        continue;
      }
    }

    if (tokens[i] === '^' && i + 1 < tokens.length) {
      var nxt = tokens[i + 1];
      if (nxt === '(') {
        var d2 = 1;
        var closePow = -1;
        for (var p = i + 2; p < tokens.length; p += 1) {
          if (tokens[p] === '(' || tokens[p].slice(-1) === '(') d2 += 1;
          else if (tokens[p] === ')') {
            d2 -= 1;
            if (d2 === 0) {
              closePow = p;
              break;
            }
          }
        }
        if (closePow !== -1) {
          var supHtml = renderRangeWithCursor(tokens, i + 2, closePow - 1, cursor);
          if (cursor === closePow) supHtml += '<span class="calc-991-cursor" aria-hidden="true"></span>';
          html += '<sup>' + (supHtml || '&nbsp;') + '</sup>';
          i = closePow + 1;
          continue;
        }
      } else if (isSimpleOperandToken(nxt)) {
        var sExp = i + 1;
        while (sExp + 1 < tokens.length && isSimpleOperandToken(tokens[sExp + 1])) {
          sExp += 1;
        }
        html += '<sup>' + renderRangeWithCursor(tokens, i + 1, sExp, cursor) + '</sup>';
        i = sExp + 1;
        continue;
      }
    }

    html += renderSingleTokenHtml(tokens[i]);
    i += 1;
  }
  if (cursor >= tokens.length) {
    html += '<span class="calc-991-cursor" aria-hidden="true"></span>';
  }
  return html;
}

function formatScalarHtml(val, useExact) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Error';
  if (useExact) {
    var ex = formatExactRationalOrSurd(val);
    if (ex && ex.html) return ex.html;
  }
  return escapeHtml(formatNumCompact(val));
}

function formatScalarPlain(val, useExact) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Error';
  if (useExact) {
    var ex = formatExactRationalOrSurd(val);
    if (ex && ex.text) return ex.text;
  }
  return formatNumCompact(val);
}

function copyTextSafe(text) {
  if (!text) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).then(function () {
      return true;
    }).catch(function () {
      return fallbackCopyText(text);
    });
  }
  return Promise.resolve(fallbackCopyText(text));
}

function fallbackCopyText(text) {
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (err) {
    return false;
  }
}

var SCAN_SKIP_KEYWORDS = [
  'nthRoot', 'PreAns', 'arcsin', 'arccos', 'arctan',
  'asinh', 'acosh', 'atanh', 'log10', 'Conjg', 'conjg',
  'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan',
  'sqrt', 'cbrt', 'Ans', 'Pol', 'Rec', 'abs', 'dms',
  'exp', 'log', 'sin', 'cos', 'tan', 'nPr', 'nCr',
  'arg', 'ln', 'pi', 'PI'
];

function extractExprVars(exprStr) {
  var s = String(exprStr != null ? exprStr : '');
  var found = [];
  var seen = {};
  var i = 0;
  while (i < s.length) {
    var ch = s[i];
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      var matchedKw = null;
      for (var k = 0; k < SCAN_SKIP_KEYWORDS.length; k += 1) {
        var kw = SCAN_SKIP_KEYWORDS[k];
        if (s.slice(i, i + kw.length) === kw) {
          matchedKw = kw;
          break;
        }
      }
      if (matchedKw) {
        i += matchedKw.length;
        continue;
      }
      if (ch === 'e' || ch === 'i') {
        i += 1;
        continue;
      }
      var varKey = ch === 'x' ? 'X' : ch;
      if (VAR_NAMES.indexOf(varKey) !== -1) {
        if (!seen[varKey]) {
          seen[varKey] = true;
          found.push(varKey);
        }
      }
      i += 1;
      continue;
    }
    i += 1;
  }
  if (found.length === 0) found.push('X');
  return found;
}

export function mountCalculator991(containerEl, opts) {
  if (!containerEl) {
    return {
      getInsertable: function () { return null; },
      refreshInsertState: function () {},
      focus: function () {},
      reset: function () {},
      destroy: function () {}
    };
  }

  var options = opts || {};
  var state = buildDefaultState();
  var destroyed = false;
  var insertFeedbackTimer = null;
  var copyFeedbackTimer = null;
  var COMP_TOOLS_ONLY_MSG = '\u2066CALC / d/dx / ∫ / SOLVE\u2069 متاح في وضع \u2066COMP\u2069 فقط';

  var rootEl = document.createElement('section');
  rootEl.className = 'calc-991-shell' + (options.isSheet ? ' is-sheet' : '');
  rootEl.setAttribute('tabindex', '-1');
  rootEl.setAttribute('aria-label', 'آلة حاسبة علمية 991 ES');

  var logoHtml = options.logoSrc
    ? '<img src="' + escapeHtml(options.logoSrc) + '" alt="شعار" class="calc-991-logo">'
    : '';
  var closeBtnHtml = typeof options.onClose === 'function'
    ? '<button type="button" class="calc-991-close" data-action="close" aria-label="إغلاق الآلة الحاسبة">✕</button>'
    : '';
  var showInsert = options.showInsertButton !== false;

  rootEl.innerHTML =
    '<div class="calc-991-header">' +
      '<div class="calc-991-brand">' +
        logoHtml +
        '<div class="calc-991-brand-text">' +
          '<div class="calc-991-title">أ/ أحمد نورالدين • <span dir="ltr" style="unicode-bidi:isolate;">991 ES</span></div>' +
          '<div class="calc-991-subtitle">NATURAL-V.P.A.M.</div>' +
        '</div>' +
      '</div>' +
      closeBtnHtml +
    '</div>' +
    '<div class="calc-991-body">' +
      '<div class="calc-991-lcd-frame">' +
        '<div class="calc-991-lcd">' +
          '<div class="calc-991-status">' +
            '<div class="calc-991-badges" data-role="badges"></div>' +
            '<button type="button" class="calc-991-angle-pill" data-role="angle" data-action="toggle-angle" title="تبديل \u2066Deg / Rad\u2069">DEG</button>' +
          '</div>' +
          '<div class="calc-991-expr-row" data-role="expr"></div>' +
          '<div class="calc-991-result-row" data-role="result"></div>' +
        '</div>' +
      '</div>' +
      '<div class="calc-991-actions">' +
        '<button type="button" class="calc-991-action-btn" data-action="copy">📋 نسخ الناتج</button>' +
        (showInsert
          ? '<button type="button" class="calc-991-action-btn is-primary" data-action="insert" disabled>📥 إدخال في خانة الحل</button>'
          : '') +
      '</div>' +
      '<div class="calc-991-drawer hidden" data-role="drawer"></div>' +
      '<div class="calc-991-ctrl-row">' +
        '<div class="calc-991-keywrap"><div class="calc-991-sublabels"></div><button type="button" class="calc-991-key is-ctrl is-shift-key" data-key="shift">SHIFT</button></div>' +
        '<div class="calc-991-keywrap"><div class="calc-991-sublabels"></div><button type="button" class="calc-991-key is-ctrl is-alpha-key" data-key="alpha">ALPHA</button></div>' +
        '<div class="calc-991-replay" aria-label="REPLAY">' +
          '<button type="button" class="calc-991-replay-btn calc-991-replay-up" data-key="up" aria-label="أعلى">▲</button>' +
          '<button type="button" class="calc-991-replay-btn calc-991-replay-left" data-key="left" aria-label="يسار">◀</button>' +
          '<button type="button" class="calc-991-replay-btn calc-991-replay-right" data-key="right" aria-label="يمين">▶</button>' +
          '<button type="button" class="calc-991-replay-btn calc-991-replay-down" data-key="down" aria-label="أسفل">▼</button>' +
        '</div>' +
        '<div class="calc-991-keywrap"><div class="calc-991-sublabels"><span class="calc-991-lbl-shift">SETUP</span></div><button type="button" class="calc-991-key is-ctrl" data-key="mode">MODE</button></div>' +
        '<div class="calc-991-keywrap"><div class="calc-991-sublabels"><span class="calc-991-lbl-shift">CLR</span></div><button type="button" class="calc-991-key is-ctrl" data-key="dr">D/R</button></div>' +
      '</div>' +
      '<div class="calc-991-workspace" data-role="workspace"></div>' +
    '</div>';

  containerEl.innerHTML = '';
  containerEl.appendChild(rootEl);

  var badgesEl = rootEl.querySelector('[data-role="badges"]');
  var angleBtn = rootEl.querySelector('[data-role="angle"]');
  var exprEl = rootEl.querySelector('[data-role="expr"]');
  var resultEl = rootEl.querySelector('[data-role="result"]');
  var drawerEl = rootEl.querySelector('[data-role="drawer"]');
  var workspaceEl = rootEl.querySelector('[data-role="workspace"]');
  var copyBtn = rootEl.querySelector('[data-action="copy"]');
  var insertBtn = rootEl.querySelector('[data-action="insert"]');
  var shiftBtn = rootEl.querySelector('[data-key="shift"]');
  var alphaBtn = rootEl.querySelector('[data-key="alpha"]');

  function buildSciKeypadHtml() {
    var out = '';
    if (state.mode === 'CMPLX') {
      out +=
        '<div class="calc-991-strip" style="margin-bottom:6px;">' +
          '<button type="button" class="calc-991-chip" data-cmplx-tok="i">i</button>' +
          '<button type="button" class="calc-991-chip" data-cmplx-tok="∠">∠</button>' +
          '<button type="button" class="calc-991-chip" data-cmplx-tok="Conjg(">Conjg(</button>' +
          '<button type="button" class="calc-991-chip" data-cmplx-tok="arg(">arg(</button>' +
          '<button type="button" class="calc-991-chip" data-cmplx-tok="abs(">abs(</button>' +
          '<button type="button" class="calc-991-chip" data-action="cmplx-cycle">a+bi ⇔ r∠θ</button>' +
        '</div>';
    }
    out += '<div class="calc-991-sci-grid">';
    for (var i = 0; i < SCI_KEYS.length; i += 1) {
      var k = SCI_KEYS[i];
      out +=
        '<div class="calc-991-keywrap">' +
          '<div class="calc-991-sublabels">' +
            (k.shiftLbl ? '<span class="calc-991-lbl-shift">' + escapeHtml(k.shiftLbl) + '</span>' : '') +
            (k.alphaLbl ? '<span class="calc-991-lbl-alpha">' + escapeHtml(k.alphaLbl) + '</span>' : '') +
          '</div>' +
          '<button type="button" class="calc-991-key" data-key="' + escapeHtml(k.id) + '">' + escapeHtml(k.label) + '</button>' +
        '</div>';
    }
    out += '</div>';
    out += '<div class="calc-991-num-grid" style="margin-top:6px;">';
    for (var j = 0; j < NUM_KEYS.length; j += 1) {
      var nk = NUM_KEYS[j];
      out +=
        '<div class="calc-991-keywrap">' +
          '<div class="calc-991-sublabels">' +
            (nk.shiftLbl ? '<span class="calc-991-lbl-shift">' + escapeHtml(nk.shiftLbl) + '</span>' : '') +
            (nk.alphaLbl ? '<span class="calc-991-lbl-alpha">' + escapeHtml(nk.alphaLbl) + '</span>' : '') +
          '</div>' +
          '<button type="button" class="calc-991-key ' + nk.cls + '" data-key="' + escapeHtml(nk.id) + '">' + escapeHtml(nk.label) + '</button>' +
        '</div>';
    }
    out += '</div>';
    return out;
  }

  function buildEqnWorkspaceHtml() {
    var subs = [
      { id: 'linear2', label: '1: anX+bnY=cn' },
      { id: 'linear3', label: '2: anX+bnY+cnZ=dn' },
      { id: 'quad', label: '3: aX²+bX+c=0' },
      { id: 'cubic', label: '4: aX³+bX²+cX+d=0' }
    ];
    var html = '<div class="calc-991-drawer">';
    html += '<div class="calc-991-strip">';
    for (var i = 0; i < subs.length; i += 1) {
      html += '<button type="button" class="calc-991-chip' + (state.eqnType === subs[i].id ? ' is-active' : '') + '" data-eqn-type="' + subs[i].id + '">' + escapeHtml(subs[i].label) + '</button>';
    }
    html += '</div>';

    var vals = state.eqnInputs[state.eqnType];
    if (state.eqnType === 'linear2') {
      var l2 = ['a₁', 'b₁', 'c₁', 'a₂', 'b₂', 'c₂'];
      html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));">';
      for (var i2 = 0; i2 < 6; i2 += 1) {
        html += '<div class="calc-991-field"><label>' + ltrIso(l2[i2]) + '</label><input type="text" class="calc-991-input" data-eqn-idx="' + i2 + '" value="' + escapeHtml(vals[i2]) + '"></div>';
      }
      html += '</div>';
    } else if (state.eqnType === 'linear3') {
      var l3 = ['a₁', 'b₁', 'c₁', 'd₁', 'a₂', 'b₂', 'c₂', 'd₂', 'a₃', 'b₃', 'c₃', 'd₃'];
      html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">';
      for (var i3 = 0; i3 < 12; i3 += 1) {
        html += '<div class="calc-991-field"><label>' + ltrIso(l3[i3]) + '</label><input type="text" class="calc-991-input" data-eqn-idx="' + i3 + '" value="' + escapeHtml(vals[i3]) + '"></div>';
      }
      html += '</div>';
    } else if (state.eqnType === 'quad') {
      var lq = ['a (X²)', 'b (X)', 'c'];
      html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));">';
      for (var iq = 0; iq < 3; iq += 1) {
        html += '<div class="calc-991-field"><label>' + ltrIso(lq[iq]) + '</label><input type="text" class="calc-991-input" data-eqn-idx="' + iq + '" value="' + escapeHtml(vals[iq]) + '"></div>';
      }
      html += '</div>';
    } else {
      var lc = ['a (X³)', 'b (X²)', 'c (X)', 'd'];
      html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">';
      for (var ic = 0; ic < 4; ic += 1) {
        html += '<div class="calc-991-field"><label>' + ltrIso(lc[ic]) + '</label><input type="text" class="calc-991-input" data-eqn-idx="' + ic + '" value="' + escapeHtml(vals[ic]) + '"></div>';
      }
      html += '</div>';
    }

    html +=
      '<div class="calc-991-strip" style="justify-content:space-between;">' +
        '<button type="button" class="calc-991-run-btn" data-action="eqn-solve" style="flex:1;">حل المعادلة (=)</button>' +
        '<button type="button" class="calc-991-chip" data-key="sd">S⇔D</button>' +
      '</div></div>';
    return html;
  }

  function buildMatrixWorkspaceHtml() {
    var names = ['A', 'B', 'C'];
    var active = state.matActive;
    var dim = state.matDims[active];
    var mat = state.matrices[active];
    var html = '<div class="calc-991-drawer">';
    html += '<div class="calc-991-strip" style="justify-content:space-between;">';
    html += '<div class="calc-991-strip">';
    for (var i = 0; i < names.length; i += 1) {
      var nm = names[i];
      html += '<button type="button" class="calc-991-chip' + (active === nm ? ' is-active' : '') + '" data-mat-tab="' + nm + '">Mat' + nm + '</button>';
    }
    html += '</div>';
    html +=
      '<div class="calc-991-strip">' +
        '<select class="calc-991-select" data-mat-dim="rows" style="width:52px;" aria-label="عدد الصفوف">' +
          '<option value="1"' + (dim.rows === 1 ? ' selected' : '') + '>1</option>' +
          '<option value="2"' + (dim.rows === 2 ? ' selected' : '') + '>2</option>' +
          '<option value="3"' + (dim.rows === 3 ? ' selected' : '') + '>3</option>' +
        '</select>' +
        '<span style="font-weight:800;">×</span>' +
        '<select class="calc-991-select" data-mat-dim="cols" style="width:52px;" aria-label="عدد الأعمدة">' +
          '<option value="1"' + (dim.cols === 1 ? ' selected' : '') + '>1</option>' +
          '<option value="2"' + (dim.cols === 2 ? ' selected' : '') + '>2</option>' +
          '<option value="3"' + (dim.cols === 3 ? ' selected' : '') + '>3</option>' +
        '</select>' +
      '</div></div>';

    html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(' + dim.cols + ', minmax(0, 1fr));">';
    for (var r = 0; r < dim.rows; r += 1) {
      for (var c = 0; c < dim.cols; c += 1) {
        html += '<input type="text" class="calc-991-input" data-mat-cell="' + r + ',' + c + '" value="' + escapeHtml(mat[r][c]) + '" aria-label="Mat' + active + ' ' + (r + 1) + ',' + (c + 1) + '">';
      }
    }
    html += '</div>';

    html += '<div class="calc-991-strip" style="justify-content:space-between;">' +
      '<div class="calc-991-strip">' +
        '<select class="calc-991-select" data-mat-pair="left" style="width:74px;" aria-label="المصفوفة الأولى">' +
          '<option value="A"' + (state.matLeft === 'A' ? ' selected' : '') + '>MatA</option>' +
          '<option value="B"' + (state.matLeft === 'B' ? ' selected' : '') + '>MatB</option>' +
          '<option value="C"' + (state.matLeft === 'C' ? ' selected' : '') + '>MatC</option>' +
        '</select>' +
        '<select class="calc-991-select" data-mat-pair="right" style="width:74px;" aria-label="المصفوفة الثانية">' +
          '<option value="A"' + (state.matRight === 'A' ? ' selected' : '') + '>MatA</option>' +
          '<option value="B"' + (state.matRight === 'B' ? ' selected' : '') + '>MatB</option>' +
          '<option value="C"' + (state.matRight === 'C' ? ' selected' : '') + '>MatC</option>' +
        '</select>' +
      '</div>' +
      '<button type="button" class="calc-991-chip" data-key="sd">S⇔D</button>' +
    '</div>';

    html += '<div class="calc-991-strip">' +
      '<button type="button" class="calc-991-chip" data-mat-op="add">' + state.matLeft + ' + ' + state.matRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-mat-op="sub">' + state.matLeft + ' − ' + state.matRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-mat-op="mul">' + state.matLeft + ' × ' + state.matRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-mat-op="det">det(Mat' + active + ')</button>' +
      '<button type="button" class="calc-991-chip" data-mat-op="inv">Mat' + active + '⁻¹</button>' +
      '<button type="button" class="calc-991-chip" data-mat-op="trn">Trn(Mat' + active + ')</button>' +
    '</div></div>';
    return html;
  }

  function buildVectorWorkspaceHtml() {
    var names = ['A', 'B', 'C'];
    var active = state.vctActive;
    var dim = state.vctDims[active];
    var vct = state.vectors[active];
    var html = '<div class="calc-991-drawer">';
    html += '<div class="calc-991-strip" style="justify-content:space-between;">';
    html += '<div class="calc-991-strip">';
    for (var i = 0; i < names.length; i += 1) {
      var nm = names[i];
      html += '<button type="button" class="calc-991-chip' + (active === nm ? ' is-active' : '') + '" data-vct-tab="' + nm + '">Vct' + nm + '</button>';
    }
    html += '</div>';
    html += '<div class="calc-991-strip">' +
      '<button type="button" class="calc-991-chip' + (dim === 2 ? ' is-active' : '') + '" data-vct-dim="2">2D</button>' +
      '<button type="button" class="calc-991-chip' + (dim === 3 ? ' is-active' : '') + '" data-vct-dim="3">3D</button>' +
    '</div></div>';

    var labels = ['x', 'y', 'z'];
    html += '<div class="calc-991-panel-grid" style="grid-template-columns:repeat(' + dim + ', minmax(0, 1fr));">';
    for (var c = 0; c < dim; c += 1) {
      html += '<div class="calc-991-field"><label>' + ltrIso(labels[c]) + '</label><input type="text" class="calc-991-input" data-vct-cell="' + c + '" value="' + escapeHtml(vct[c]) + '"></div>';
    }
    html += '</div>';

    html += '<div class="calc-991-strip" style="justify-content:space-between;">' +
      '<div class="calc-991-strip">' +
        '<select class="calc-991-select" data-vct-pair="left" style="width:74px;" aria-label="المتجه الأول">' +
          '<option value="A"' + (state.vctLeft === 'A' ? ' selected' : '') + '>VctA</option>' +
          '<option value="B"' + (state.vctLeft === 'B' ? ' selected' : '') + '>VctB</option>' +
          '<option value="C"' + (state.vctLeft === 'C' ? ' selected' : '') + '>VctC</option>' +
        '</select>' +
        '<select class="calc-991-select" data-vct-pair="right" style="width:74px;" aria-label="المتجه الثاني">' +
          '<option value="A"' + (state.vctRight === 'A' ? ' selected' : '') + '>VctA</option>' +
          '<option value="B"' + (state.vctRight === 'B' ? ' selected' : '') + '>VctB</option>' +
          '<option value="C"' + (state.vctRight === 'C' ? ' selected' : '') + '>VctC</option>' +
        '</select>' +
      '</div>' +
      '<button type="button" class="calc-991-chip" data-key="sd">S⇔D</button>' +
    '</div>';

    html += '<div class="calc-991-strip">' +
      '<button type="button" class="calc-991-chip" data-vct-op="add">' + state.vctLeft + ' + ' + state.vctRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-vct-op="sub">' + state.vctLeft + ' − ' + state.vctRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-vct-op="dot">' + state.vctLeft + ' · ' + state.vctRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-vct-op="cross">' + state.vctLeft + ' × ' + state.vctRight + '</button>' +
      '<button type="button" class="calc-991-chip" data-vct-op="abs">Abs(Vct' + active + ')</button>' +
    '</div></div>';
    return html;
  }

  function buildTableWorkspaceHtml() {
    var ti = state.tableInputs;
    return (
      '<div class="calc-991-drawer">' +
        '<div class="calc-991-form-grid">' +
          '<div class="calc-991-field is-full"><label>' + ltrIso('f(x)') + '</label><input type="text" class="calc-991-input" data-table-field="expr" value="' + escapeHtml(ti.expr) + '" placeholder="x^2+1"></div>' +
          '<div class="calc-991-field"><label>البداية (' + ltrIso('Start') + ')</label><input type="text" class="calc-991-input" data-table-field="start" value="' + escapeHtml(ti.start) + '"></div>' +
          '<div class="calc-991-field"><label>النهاية (' + ltrIso('End') + ')</label><input type="text" class="calc-991-input" data-table-field="end" value="' + escapeHtml(ti.end) + '"></div>' +
          '<div class="calc-991-field"><label>الخطوة (' + ltrIso('Step') + ')</label><input type="text" class="calc-991-input" data-table-field="step" value="' + escapeHtml(ti.step) + '"></div>' +
          '<div class="calc-991-field" style="justify-content:flex-end;"><button type="button" class="calc-991-run-btn" data-action="table-run">إنشاء الجدول (=)</button></div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderWorkspace() {
    if (state.mode === 'COMP' || state.mode === 'CMPLX') {
      workspaceEl.innerHTML = buildSciKeypadHtml();
    } else if (state.mode === 'EQN') {
      workspaceEl.innerHTML = buildEqnWorkspaceHtml();
    } else if (state.mode === 'MATRIX') {
      workspaceEl.innerHTML = buildMatrixWorkspaceHtml();
    } else if (state.mode === 'VECTOR') {
      workspaceEl.innerHTML = buildVectorWorkspaceHtml();
    } else if (state.mode === 'TABLE') {
      workspaceEl.innerHTML = buildTableWorkspaceHtml();
    }
  }

  function computeDrawerKey() {
    if (state.modeMenuOpen) return 'mode:' + state.mode;
    if (state.stoPending) return 'sto';
    if (state.rclOpen) return 'rcl';
    if (state.activeDrawer === 'calc') {
      var varsNeeded = extractExprVars(state.tokens.join('') || 'X');
      return 'calc:' + varsNeeded.join(',');
    }
    return state.activeDrawer || '';
  }

  function renderDrawer() {
    var nextKey = computeDrawerKey();
    if (!nextKey) {
      state.renderedDrawerKey = '';
      drawerEl.innerHTML = '';
      drawerEl.classList.add('hidden');
      return;
    }

    // Preserve active drawer inputs and focus when toggling DEG/RAD or SHIFT/ALPHA
    if (state.renderedDrawerKey === nextKey) {
      var angleBadge = drawerEl.querySelector('[data-role="drawer-angle"]');
      if (angleBadge) {
        angleBadge.textContent = state.deg ? 'DEG' : 'RAD';
      }
      return;
    }

    state.renderedDrawerKey = nextKey;

    if (state.modeMenuOpen) {
      var mHtml = '<div class="calc-991-drawer-head"><span>اختر وضع الآلة (' + ltrIso('MODE') + ')</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div><div class="calc-991-mode-grid">';
      for (var i = 0; i < MODE_LIST.length; i += 1) {
        var m = MODE_LIST[i];
        mHtml += '<button type="button" class="calc-991-mode-btn' + (state.mode === m.id ? ' is-active' : '') + '" data-mode="' + m.id + '"><strong>' + escapeHtml(m.label) + '</strong><span>' + m.descAr + '</span></button>';
      }
      mHtml += '</div>';
      drawerEl.innerHTML = mHtml;
      drawerEl.classList.remove('hidden');
      return;
    }

    if (state.rclOpen || state.stoPending) {
      var headLbl = state.stoPending
        ? 'اختر المتغير للتخزين (' + ltrIso('STO') + ')'
        : 'استدعاء المتغيرات (' + ltrIso('RCL') + ')';
      var vHtml = '<div class="calc-991-drawer-head"><span>' + headLbl + '</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div><div class="calc-991-strip">';
      for (var vi = 0; vi < VAR_NAMES.length; vi += 1) {
        var vn = VAR_NAMES[vi];
        vHtml += '<button type="button" class="calc-991-chip" data-var-pick="' + vn + '">' + vn + '=' + escapeHtml(formatNumCompact(state.vars[vn])) + '</button>';
      }
      vHtml += '</div>';
      drawerEl.innerHTML = vHtml;
      drawerEl.classList.remove('hidden');
      return;
    }

    if (state.activeDrawer === 'deriv') {
      drawerEl.innerHTML =
        '<div class="calc-991-drawer-head"><span>التفاضل العددي ' + ltrIso('d/dx') + ' (<span dir="ltr" data-role="drawer-angle" style="unicode-bidi:isolate;">' + (state.deg ? 'DEG' : 'RAD') + '</span>)</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div>' +
        '<div class="calc-991-form-grid">' +
          '<div class="calc-991-field is-full"><label>' + ltrIso('f(x)') + '</label><input type="text" class="calc-991-input" data-helper-field="deriv-expr" value="' + escapeHtml(state.drawerDrafts.derivExpr) + '"></div>' +
          '<div class="calc-991-field"><label>عند ' + ltrIso('x') + ' =</label><input type="text" class="calc-991-input" data-helper-field="deriv-x" value="' + escapeHtml(state.drawerDrafts.derivX) + '"></div>' +
          '<div class="calc-991-field" style="justify-content:flex-end;"><button type="button" class="calc-991-run-btn" data-action="run-deriv">احسب ' + ltrIso('d/dx') + '</button></div>' +
        '</div>';
      drawerEl.classList.remove('hidden');
      return;
    }

    if (state.activeDrawer === 'integral') {
      drawerEl.innerHTML =
        '<div class="calc-991-drawer-head"><span>التكامل المحدود ' + ltrIso('∫') + ' (<span dir="ltr" data-role="drawer-angle" style="unicode-bidi:isolate;">' + (state.deg ? 'DEG' : 'RAD') + '</span>)</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div>' +
        '<div class="calc-991-form-grid">' +
          '<div class="calc-991-field is-full"><label>' + ltrIso('f(x)') + '</label><input type="text" class="calc-991-input" data-helper-field="int-expr" value="' + escapeHtml(state.drawerDrafts.intExpr) + '"></div>' +
          '<div class="calc-991-field"><label>من ' + ltrIso('a') + ' =</label><input type="text" class="calc-991-input" data-helper-field="int-a" value="' + escapeHtml(state.drawerDrafts.intA) + '"></div>' +
          '<div class="calc-991-field"><label>إلى ' + ltrIso('b') + ' =</label><input type="text" class="calc-991-input" data-helper-field="int-b" value="' + escapeHtml(state.drawerDrafts.intB) + '"></div>' +
          '<div class="calc-991-field is-full"><button type="button" class="calc-991-run-btn" data-action="run-integral" style="width:100%;">احسب التكامل ' + ltrIso('∫') + '</button></div>' +
        '</div>';
      drawerEl.classList.remove('hidden');
      return;
    }

    if (state.activeDrawer === 'calc') {
      var exprForCalc = state.tokens.join('') || 'X';
      var varsNeeded = extractExprVars(exprForCalc);
      var cHtml = '<div class="calc-991-drawer-head"><span>تعويض القيم (' + ltrIso('CALC') + ')</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div><div class="calc-991-form-grid">';
      for (var ci = 0; ci < varsNeeded.length; ci += 1) {
        var vName = varsNeeded[ci];
        var draftVal = Object.prototype.hasOwnProperty.call(state.drawerDrafts.calcVars, vName)
          ? state.drawerDrafts.calcVars[vName]
          : formatNumCompact(state.vars[vName]);
        cHtml += '<div class="calc-991-field"><label>' + ltrIso(vName) + ' =</label><input type="text" class="calc-991-input" data-calc-var="' + vName + '" value="' + escapeHtml(draftVal) + '"></div>';
      }
      cHtml += '<div class="calc-991-field is-full"><button type="button" class="calc-991-run-btn" data-action="run-calc" style="width:100%;">احسب القيمة (=)</button></div></div>';
      drawerEl.innerHTML = cHtml;
      drawerEl.classList.remove('hidden');
      return;
    }

    if (state.activeDrawer === 'solve') {
      drawerEl.innerHTML =
        '<div class="calc-991-drawer-head"><span>حل المعادلة عددياً (' + ltrIso('SOLVE') + ')</span><button type="button" class="calc-991-drawer-close" data-action="close-drawer" aria-label="إغلاق">✕</button></div>' +
        '<div class="calc-991-form-grid">' +
          '<div class="calc-991-field is-full"><label>المعادلة (في ' + ltrIso('x') + ' أو ' + ltrIso('X') + ')</label><input type="text" class="calc-991-input" data-helper-field="solve-eq" value="' + escapeHtml(state.drawerDrafts.solveEq) + '"></div>' +
          '<div class="calc-991-field"><label>التخمين ' + ltrIso('X₀') + '</label><input type="text" class="calc-991-input" data-helper-field="solve-x0" value="' + escapeHtml(state.drawerDrafts.solveX0) + '"></div>' +
          '<div class="calc-991-field" style="justify-content:flex-end;"><button type="button" class="calc-991-run-btn" data-action="run-solve">حل (' + ltrIso('SOLVE') + ')</button></div>' +
        '</div>';
      drawerEl.classList.remove('hidden');
      return;
    }
  }

  function renderMatrixGridHtml(mat, useExact) {
    var rows = mat.length;
    var cols = mat[0].length;
    var out = '<div class="calc-991-mat-grid" style="grid-template-columns:repeat(' + cols + ', auto);">';
    for (var r = 0; r < rows; r += 1) {
      for (var c = 0; c < cols; c += 1) {
        out += '<span class="calc-991-mat-cell">' + formatScalarHtml(mat[r][c], useExact) + '</span>';
      }
    }
    out += '</div>';
    return out;
  }

  function getPlainCopyText() {
    if (state.statusNote && !state.lastResult) return state.statusNote;
    if (state.mode === 'COMP') {
      var r = state.lastResult;
      if (!r) return state.tokens.join('');
      if (!r.ok) return r.error || 'Error';
      if (r.multi && r.formatted) return r.formatted;
      if (state.displayMode === 'dms') return formatDms(r.value);
      if (state.displayMode === 'eng') return formatEngNotation(r.value, state.engExpOffset) || formatNumCompact(r.value);
      if (state.displayMode === 'exact' && r.exact && r.exact.text) return r.exact.text;
      return formatNumCompact(r.value);
    }
    if (state.mode === 'CMPLX') {
      var cr = state.lastResult;
      if (!cr) return state.tokens.join('');
      if (!cr.ok) return cr.error || 'Error';
      if (state.displayMode === 'polar') return cr.polarText || '';
      if (state.displayMode === 'exact') return cr.displayExact || cr.displayDec || '';
      return cr.displayDec || '';
    }
    if (state.mode === 'EQN') {
      var er = state.eqnResult;
      if (!er) return '';
      if (!er.ok) return er.error || 'Error';
      if (er.status === 'none') return 'No Solution';
      if (er.status === 'infinite') return 'Infinite Solutions';
      if (er.kind === 'linear2') {
        return 'X = ' + (state.eqnExact ? er.xExact : formatNumCompact(er.x)) + ', Y = ' + (state.eqnExact ? er.yExact : formatNumCompact(er.y));
      }
      if (er.kind === 'linear3') {
        return 'X = ' + (state.eqnExact ? er.xExact : formatNumCompact(er.x)) + ', Y = ' + (state.eqnExact ? er.yExact : formatNumCompact(er.y)) + ', Z = ' + (state.eqnExact ? er.zExact : formatNumCompact(er.z));
      }
      if (er.roots) {
        return er.roots.map(function (rt, idx) {
          return 'X' + (idx + 1) + ' = ' + (state.eqnExact ? rt.exactText : rt.decText);
        }).join(', ');
      }
    }
    if (state.mode === 'MATRIX' && state.matResult) {
      var mr = state.matResult;
      if (!mr.ok) return mr.error || 'Error';
      if (typeof mr.scalar === 'number') return formatScalarPlain(mr.scalar, state.matExact);
      if (mr.matrix) {
        return mr.matrix.map(function (row) {
          return '[' + row.map(function (v) { return formatScalarPlain(v, state.matExact); }).join(', ') + ']';
        }).join(' ; ');
      }
    }
    if (state.mode === 'VECTOR' && state.vctResult) {
      var vr = state.vctResult;
      if (!vr.ok) return vr.error || 'Error';
      if (typeof vr.scalar === 'number') return formatScalarPlain(vr.scalar, state.vctExact);
      if (vr.vector) {
        return '[' + vr.vector.map(function (v) { return formatScalarPlain(v, state.vctExact); }).join(', ') + ']';
      }
    }
    if (state.mode === 'TABLE' && state.tableResult) {
      var tr = state.tableResult;
      if (!tr.ok) return tr.error || 'Error';
      return tr.rows.map(function (row) {
        return row.x + ': ' + (row.y === null ? row.error : formatNumCompact(row.y));
      }).join('\n');
    }
    return '';
  }

  function renderLcd() {
    // Badges
    var bHtml = '';
    if (state.shift) bHtml += '<span class="calc-991-badge is-shift">S</span>';
    if (state.alpha) bHtml += '<span class="calc-991-badge is-alpha">A</span>';
    if (state.stoPending) bHtml += '<span class="calc-991-badge is-sto">STO</span>';
    if (state.hypMode === 'hyp') bHtml += '<span class="calc-991-badge is-hyp">HYP</span>';
    if (state.hypMode === 'inv') bHtml += '<span class="calc-991-badge is-hyp">HYP⁻¹</span>';
    if (Math.abs(state.vars.M) > 1e-12) bHtml += '<span class="calc-991-badge">M</span>';
    bHtml += '<span class="calc-991-badge is-mode" data-role="mode-badge">' + escapeHtml(state.mode) + '</span>';
    badgesEl.innerHTML = bHtml;

    angleBtn.textContent = state.deg ? 'DEG' : 'RAD';
    shiftBtn.classList.toggle('is-active-mod', state.shift);
    alphaBtn.classList.toggle('is-active-mod', state.alpha);

    resultEl.classList.remove('is-error');

    if (state.mode === 'COMP' || state.mode === 'CMPLX') {
      exprEl.style.display = 'flex';
      exprEl.innerHTML = '<div class="calc-991-expr-rich">' + renderTokensNaturalHtml(state.tokens, state.cursor) + '</div>';

      if (state.statusNote) {
        if (/[\u0600-\u06FF]/.test(state.statusNote)) {
          resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.86rem;">' + escapeHtml(state.statusNote) + '</span>';
        } else {
          resultEl.innerHTML = '<span>' + escapeHtml(state.statusNote) + '</span>';
        }
        return;
      }

      var r = state.lastResult;
      if (!r) {
        resultEl.innerHTML = '';
        return;
      }
      if (!r.ok) {
        resultEl.classList.add('is-error');
        resultEl.innerHTML = '<span>' + escapeHtml(r.error || 'Error') + '</span>';
        return;
      }
      if (state.mode === 'CMPLX') {
        if (state.displayMode === 'polar') {
          resultEl.innerHTML = '<span>' + escapeHtml(r.polarText || '') + '</span>';
        } else if (state.displayMode === 'exact') {
          resultEl.innerHTML = '<span>' + escapeHtml(r.displayExact || r.displayDec || '') + '</span>';
        } else {
          resultEl.innerHTML = '<span>' + escapeHtml(r.displayDec || '') + '</span>';
        }
        return;
      }

      if (r.multi && r.formatted) {
        resultEl.innerHTML = '<span>' + escapeHtml(r.formatted) + '</span>';
      } else if (state.displayMode === 'dms') {
        resultEl.innerHTML = '<span>' + escapeHtml(formatDms(r.value)) + '</span>';
      } else if (state.displayMode === 'eng') {
        resultEl.innerHTML = '<span>' + escapeHtml(formatEngNotation(r.value, state.engExpOffset) || formatNumCompact(r.value)) + '</span>';
      } else if (state.displayMode === 'exact' && r.exact && r.exact.html) {
        resultEl.innerHTML = '<span>' + r.exact.html + '</span>';
      } else {
        resultEl.innerHTML = '<span>' + escapeHtml(formatNumCompact(r.value)) + '</span>';
      }
      return;
    }

    if (state.mode === 'EQN') {
      exprEl.style.display = 'flex';
      var eqnTitles = {
        linear2: 'EQN: aₙX + bₙY = cₙ',
        linear3: 'EQN: aₙX + bₙY + cₙZ = dₙ',
        quad: 'EQN: aX² + bX + c = 0',
        cubic: 'EQN: aX³ + bX² + cX + d = 0'
      };
      exprEl.innerHTML = '<span>' + escapeHtml(eqnTitles[state.eqnType]) + '</span>';
      var er = state.eqnResult;
      if (!er) {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.78rem;opacity:0.75;">أدخل المعاملات واضغط حل المعادلة</span>';
        return;
      }
      if (!er.ok) {
        resultEl.classList.add('is-error');
        resultEl.innerHTML = '<span>' + escapeHtml(er.error || 'Math ERROR') + '</span>';
        return;
      }
      if (er.status === 'none') {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.88rem;">' + ltrIso('No Solution') + ' (لا يوجد حل)</span>';
        return;
      }
      if (er.status === 'infinite') {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.88rem;">' + ltrIso('Infinite Solutions') + ' (عدد لا نهائي)</span>';
        return;
      }
      if (er.kind === 'linear2') {
        var xH2 = state.eqnExact ? formatScalarHtml(er.x, true) : escapeHtml(formatNumCompact(er.x));
        var yH2 = state.eqnExact ? formatScalarHtml(er.y, true) : escapeHtml(formatNumCompact(er.y));
        resultEl.innerHTML = '<div class="calc-991-result-stack"><div class="calc-991-result-line"><span>X =</span><span>' + xH2 + '</span></div><div class="calc-991-result-line"><span>Y =</span><span>' + yH2 + '</span></div></div>';
        return;
      }
      if (er.kind === 'linear3') {
        var xH3 = state.eqnExact ? formatScalarHtml(er.x, true) : escapeHtml(formatNumCompact(er.x));
        var yH3 = state.eqnExact ? formatScalarHtml(er.y, true) : escapeHtml(formatNumCompact(er.y));
        var zH3 = state.eqnExact ? formatScalarHtml(er.z, true) : escapeHtml(formatNumCompact(er.z));
        resultEl.innerHTML = '<div class="calc-991-result-stack">' +
          '<div class="calc-991-result-line"><span>X =</span><span>' + xH3 + '</span></div>' +
          '<div class="calc-991-result-line"><span>Y =</span><span>' + yH3 + '</span></div>' +
          '<div class="calc-991-result-line"><span>Z =</span><span>' + zH3 + '</span></div></div>';
        return;
      }
      if (er.roots) {
        var stackHtml = '<div class="calc-991-result-stack">';
        for (var ri = 0; ri < er.roots.length; ri += 1) {
          var rt = er.roots[ri];
          var valHtml = state.eqnExact && rt.exactHtml ? rt.exactHtml : escapeHtml(state.eqnExact ? rt.exactText : rt.decText);
          var lbl = er.roots.length === 1 ? 'X =' : 'X' + (ri + 1) + ' =';
          stackHtml += '<div class="calc-991-result-line"><span>' + lbl + '</span><span>' + valHtml + '</span></div>';
        }
        if (er.vertex) {
          var vxH = state.eqnExact ? formatScalarHtml(er.vertex.x, true) : escapeHtml(formatNumCompact(er.vertex.x));
          var vyH = state.eqnExact ? formatScalarHtml(er.vertex.y, true) : escapeHtml(formatNumCompact(er.vertex.y));
          stackHtml += '<div class="calc-991-result-line"><span>Vertex =</span><span>(' + vxH + ' , ' + vyH + ')</span></div>';
        }
        stackHtml += '</div>';
        resultEl.innerHTML = stackHtml;
        return;
      }
    }

    if (state.mode === 'MATRIX') {
      exprEl.style.display = 'flex';
      var md = state.matDims[state.matActive];
      exprEl.innerHTML = '<span>Mat' + state.matActive + ' (' + md.rows + '×' + md.cols + ')' + (state.matResult && state.matResult.label ? ' • ' + escapeHtml(state.matResult.label) : '') + '</span>';
      var mr = state.matResult;
      if (!mr) {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.78rem;opacity:0.75;">عدّل المصفوفات ثم اختر العملية</span>';
        return;
      }
      if (!mr.ok) {
        resultEl.classList.add('is-error');
        resultEl.innerHTML = '<span>' + escapeHtml(mr.error || 'Math ERROR') + '</span>';
        return;
      }
      if (typeof mr.scalar === 'number') {
        resultEl.innerHTML = '<span>' + formatScalarHtml(mr.scalar, state.matExact) + '</span>';
        return;
      }
      if (mr.matrix) {
        resultEl.innerHTML = renderMatrixGridHtml(mr.matrix, state.matExact);
        return;
      }
    }

    if (state.mode === 'VECTOR') {
      exprEl.style.display = 'flex';
      exprEl.innerHTML = '<span>Vct' + state.vctActive + ' (' + state.vctDims[state.vctActive] + 'D)' + (state.vctResult && state.vctResult.label ? ' • ' + escapeHtml(state.vctResult.label) : '') + '</span>';
      var vr = state.vctResult;
      if (!vr) {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.78rem;opacity:0.75;">عدّل المتجهات ثم اختر العملية</span>';
        return;
      }
      if (!vr.ok) {
        resultEl.classList.add('is-error');
        resultEl.innerHTML = '<span>' + escapeHtml(vr.error || 'Dimension ERROR') + '</span>';
        return;
      }
      if (typeof vr.scalar === 'number') {
        resultEl.innerHTML = '<span>' + formatScalarHtml(vr.scalar, state.vctExact) + '</span>';
        return;
      }
      if (vr.vector) {
        var vCells = vr.vector.map(function (v) { return formatScalarHtml(v, state.vctExact); }).join(' , ');
        resultEl.innerHTML = '<span>[' + vCells + ']</span>';
        return;
      }
    }

    if (state.mode === 'TABLE') {
      exprEl.style.display = 'flex';
      exprEl.innerHTML = '<span>f(x) = ' + escapeHtml(state.tableInputs.expr || '') + '</span>';
      var tr = state.tableResult;
      if (!tr) {
        resultEl.innerHTML = '<span dir="rtl" style="unicode-bidi:isolate;font-family:\'Cairo\',\'Segoe UI\',Tahoma,sans-serif;font-size:0.78rem;opacity:0.75;">اضغط إنشاء الجدول لعرض القيم</span>';
        return;
      }
      if (!tr.ok) {
        resultEl.classList.add('is-error');
        resultEl.innerHTML = '<span>' + escapeHtml(tr.error || 'Range ERROR') + '</span>';
        return;
      }
      var tHtml = '<div class="calc-991-table-wrap"><table class="calc-991-table"><thead><tr><th>x</th><th>f(x)</th></tr></thead><tbody>';
      for (var ti = 0; ti < tr.rows.length; ti += 1) {
        var row = tr.rows[ti];
        tHtml += '<tr><td>' + escapeHtml(formatNumCompact(row.x)) + '</td>';
        if (row.y === null) {
          tHtml += '<td class="is-err">' + escapeHtml(row.error || 'Math ERROR') + '</td></tr>';
        } else {
          tHtml += '<td>' + escapeHtml(formatNumCompact(row.y)) + '</td></tr>';
        }
      }
      tHtml += '</tbody></table></div>';
      resultEl.innerHTML = tHtml;
    }
  }

  function getInsertable() {
    if (state.mode !== 'COMP') return null;
    if (state.activeDrawer || state.modeMenuOpen || state.statusNote || state.stoPending || state.rclOpen) return null;
    if (!state.justEvaluated || !state.lastResult || state.lastResult.ok !== true) return null;
    return getInsertableScalar(state.lastResult);
  }

  function refreshInsertState() {
    if (!insertBtn) return;
    var val = getInsertable();
    var allowed = typeof options.canInsert === 'function' ? Boolean(options.canInsert()) : true;
    insertBtn.disabled = !(val !== null && allowed);
  }

  function renderAll() {
    if (destroyed) return;
    renderLcd();
    renderDrawer();
    refreshInsertState();
  }

  function clearModifiers() {
    state.shift = false;
    state.alpha = false;
  }

  function insertTokens(tokList, isContinuationOp) {
    state.statusNote = '';
    state.lastEvalKind = null;
    if (state.justEvaluated) {
      if (isContinuationOp && state.lastResult && state.lastResult.ok) {
        state.tokens = ['Ans'];
        state.cursor = 1;
      } else {
        state.tokens = [];
        state.cursor = 0;
      }
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
      state.engExpOffset = 0;
    }
    for (var i = 0; i < tokList.length; i += 1) {
      state.tokens.splice(state.cursor, 0, tokList[i]);
      state.cursor += 1;
    }
    state.historyIdx = -1;
    renderAll();
  }

  function runEvaluation() {
    state.statusNote = '';
    state.activeDrawer = null;
    state.rclOpen = false;
    state.stoPending = false;
    state.lastEvalKind = null;
    var exprStr = state.tokens.join('');
    if (!exprStr.trim()) {
      return;
    }
    if (state.mode === 'CMPLX') {
      var cres = evaluateComplexExpression(exprStr, {
        deg: state.deg,
        vars: state.vars,
        ans: state.complexAns,
        preAns: state.complexPreAns
      });
      state.lastResult = cres;
      state.justEvaluated = true;
      if (cres.ok) {
        state.complexPreAns = state.complexAns;
        state.complexAns = { re: cres.re, im: cres.im };
        state.history.push({ tokens: state.tokens.slice(), result: cres });
        if (state.history.length > 30) state.history.shift();
      }
      renderAll();
      return;
    }

    var evalVars = Object.assign({}, state.vars, { x: state.vars.X });
    var res = evaluateExpression(state.tokens, {
      deg: state.deg,
      vars: evalVars,
      ans: state.ans,
      preAns: state.preAns
    });
    state.lastResult = res;
    state.justEvaluated = true;
    state.displayMode = 'exact';
    state.engExpOffset = 0;
    if (res.ok) {
      if (res.assignedVars) {
        if (typeof res.assignedVars.X === 'number') state.vars.X = res.assignedVars.X;
        if (typeof res.assignedVars.Y === 'number') state.vars.Y = res.assignedVars.Y;
      }
      if (typeof res.value === 'number' && Number.isFinite(res.value)) {
        state.preAns = state.ans;
        state.ans = res.value;
      }
      state.history.push({ tokens: state.tokens.slice(), result: res });
      if (state.history.length > 30) state.history.shift();
    }
    renderAll();
  }

  function storeValueToVar(varName) {
    state.stoPending = false;
    if (state.mode !== 'COMP') {
      state.statusNote = '\u2066M+ / STO\u2069 متاح في وضع \u2066COMP\u2069 فقط';
      renderAll();
      return;
    }
    var val = null;
    if (state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      val = state.lastResult.value;
    } else if (state.tokens.length > 0) {
      var evalRes = evaluateExpression(state.tokens, {
        deg: state.deg,
        vars: state.vars,
        ans: state.ans,
        preAns: state.preAns
      });
      if (!evalRes.ok || typeof evalRes.value !== 'number') {
        state.lastResult = evalRes;
        state.justEvaluated = true;
        renderAll();
        return;
      }
      val = evalRes.value;
      state.preAns = state.ans;
      state.ans = val;
      state.lastResult = evalRes;
      state.justEvaluated = true;
    } else {
      val = state.ans;
    }
    state.vars[varName] = val;
    state.statusNote = 'Ans → ' + varName + ' = ' + formatNumCompact(val);
    renderAll();
  }

  function adjustMemory(sign) {
    if (state.mode !== 'COMP') {
      state.statusNote = '\u2066M+ / STO\u2069 متاح في وضع \u2066COMP\u2069 فقط';
      renderAll();
      return;
    }
    var val = null;
    if (state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      val = state.lastResult.value;
    } else if (state.tokens.length > 0) {
      var evalRes = evaluateExpression(state.tokens, {
        deg: state.deg,
        vars: state.vars,
        ans: state.ans,
        preAns: state.preAns
      });
      if (!evalRes.ok || typeof evalRes.value !== 'number') {
        state.lastResult = evalRes;
        state.justEvaluated = true;
        renderAll();
        return;
      }
      val = evalRes.value;
      state.lastResult = evalRes;
      state.justEvaluated = true;
      state.preAns = state.ans;
      state.ans = val;
    }
    if (val !== null) {
      state.vars.M = (state.vars.M || 0) + sign * val;
      state.statusNote = 'M = ' + formatNumCompact(state.vars.M);
      renderAll();
    }
  }

  function handleDmsPress(forceOnly) {
    if (!forceOnly && !state.justEvaluated) {
      // Smart DMS delimiter insertion in expression
      var textBefore = state.tokens.slice(0, state.cursor).join('');
      var lastDeg = textBefore.lastIndexOf('°');
      var lastMin = textBefore.lastIndexOf('′');
      var nextMark = '°';
      if (lastDeg !== -1 && lastDeg > lastMin) {
        nextMark = '′';
      } else if (lastMin !== -1 && lastMin > textBefore.lastIndexOf('″')) {
        nextMark = '″';
      }
      insertTokens([nextMark], false);
      return;
    }
    if (state.mode === 'COMP' && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      if (forceOnly) {
        state.displayMode = 'dms';
      } else {
        state.displayMode = state.displayMode === 'dms' ? 'exact' : 'dms';
      }
      renderAll();
    }
  }

  function handleSdToggle() {
    if (state.mode === 'COMP') {
      if (state.lastResult && state.lastResult.ok) {
        state.displayMode = state.displayMode === 'dec' ? 'exact' : 'dec';
        renderAll();
      }
      return;
    }
    if (state.mode === 'CMPLX') {
      if (state.lastResult && state.lastResult.ok) {
        state.displayMode = state.displayMode === 'exact' ? 'dec' : 'exact';
        renderAll();
      }
      return;
    }
    if (state.mode === 'EQN') {
      state.eqnExact = !state.eqnExact;
      renderAll();
      return;
    }
    if (state.mode === 'MATRIX') {
      state.matExact = !state.matExact;
      renderAll();
      return;
    }
    if (state.mode === 'VECTOR') {
      state.vctExact = !state.vctExact;
      renderAll();
    }
  }

  function handleActionSpec(spec, keyMeta) {
    if (state.stoPending && keyMeta && keyMeta.varName) {
      clearModifiers();
      storeValueToVar(keyMeta.varName);
      return;
    }
    if (!spec) return;

    if (spec.token) {
      var contOps = ['+', '-', '*', '÷', '/', '^', '^2', '^3', '^-1', '!', '%', 'nPr', 'nCr', 'ⁿ√'];
      insertTokens([spec.token], contOps.indexOf(spec.token) !== -1);
      return;
    }
    if (spec.tokens) {
      var firstIsCont = spec.tokens[0] === '*';
      insertTokens(spec.tokens, firstIsCont);
      return;
    }
    if (spec.trig) {
      var fn = spec.trig;
      if (state.hypMode === 'inv') {
        if (fn === 'sin' || fn === 'cos' || fn === 'tan') {
          fn = 'a' + fn + 'h';
        } else {
          fn = fn + 'h';
        }
        state.hypMode = null;
      } else if (state.hypMode === 'hyp') {
        fn = fn + 'h';
        state.hypMode = null;
      }
      insertTokens([fn + '('], false);
      return;
    }

    var act = spec.action;
    if (act === 'equals') {
      runEvaluation();
    } else if (act === 'del') {
      state.statusNote = '';
      if (state.justEvaluated) {
        state.justEvaluated = false;
        state.lastResult = null;
        state.cursor = state.tokens.length;
      } else if (state.cursor > 0) {
        state.tokens.splice(state.cursor - 1, 1);
        state.cursor -= 1;
      }
      renderAll();
    } else if (act === 'ac') {
      state.tokens = [];
      state.cursor = 0;
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
      state.engExpOffset = 0;
      state.lastEvalKind = null;
      state.statusNote = '';
      state.activeDrawer = null;
      state.rclOpen = false;
      state.stoPending = false;
      state.modeMenuOpen = false;
      renderAll();
    } else if (act === 'off') {
      reset();
      if (typeof options.onClose === 'function') {
        options.onClose();
      }
    } else if (act === 'insert-logab') {
      insertTokens(['log(', ',', ')'], false);
      if (state.cursor >= 2) {
        state.cursor -= 2;
      }
      renderAll();
    } else if (act === 'toggle-hyp') {
      state.hypMode = state.hypMode === 'hyp' ? null : 'hyp';
      renderAll();
    } else if (act === 'toggle-hyp-inv') {
      state.hypMode = state.hypMode === 'inv' ? null : 'inv';
      renderAll();
    } else if (act === 'toggle-sd') {
      handleSdToggle();
    } else if (act === 'cmplx-cycle') {
      if (state.mode !== 'CMPLX') {
        switchMode('CMPLX');
      } else {
        if (state.displayMode === 'exact') state.displayMode = 'dec';
        else if (state.displayMode === 'dec') state.displayMode = 'polar';
        else state.displayMode = 'exact';
        renderAll();
      }
    } else if (act === 'dms') {
      handleDmsPress(false);
    } else if (act === 'dms-force') {
      handleDmsPress(true);
    } else if (act === 'toggle-sto') {
      if (state.mode !== 'COMP') {
        state.statusNote = '\u2066M+ / STO\u2069 متاح في وضع \u2066COMP\u2069 فقط';
        state.stoPending = false;
        renderAll();
        return;
      }
      state.stoPending = !state.stoPending;
      state.rclOpen = false;
      state.activeDrawer = null;
      state.modeMenuOpen = false;
      renderAll();
    } else if (act === 'toggle-rcl') {
      state.rclOpen = !state.rclOpen;
      state.stoPending = false;
      state.activeDrawer = null;
      state.modeMenuOpen = false;
      renderAll();
    } else if (act === 'm-plus') {
      adjustMemory(1);
    } else if (act === 'm-minus') {
      adjustMemory(-1);
    } else if (act === 'open-calc') {
      if (!guardCompToolsMode()) return;
      if (state.activeDrawer === 'calc') {
        state.activeDrawer = null;
      } else {
        state.drawerDrafts.calcVars = {};
        state.activeDrawer = 'calc';
      }
      state.modeMenuOpen = false;
      state.rclOpen = false;
      state.stoPending = false;
      renderAll();
    } else if (act === 'open-solve') {
      if (!guardCompToolsMode()) return;
      if (state.activeDrawer === 'solve') {
        state.activeDrawer = null;
      } else {
        var rawSolve = state.tokens.join('');
        var useRawSolve = rawSolve && state.lastEvalKind !== 'deriv' && state.lastEvalKind !== 'integral' && rawSolve.indexOf('d/dx(') !== 0 && rawSolve.indexOf('∫(') !== 0;
        state.drawerDrafts.solveEq = useRawSolve ? rawSolve : state.lastRawSolve.eq;
        state.drawerDrafts.solveX0 = formatNumCompact(state.vars.X);
        state.activeDrawer = 'solve';
      }
      state.modeMenuOpen = false;
      state.rclOpen = false;
      state.stoPending = false;
      renderAll();
    } else if (act === 'open-deriv') {
      if (!guardCompToolsMode()) return;
      if (state.activeDrawer === 'deriv') {
        state.activeDrawer = null;
      } else {
        var rawD = state.tokens.join('');
        var useRawD = rawD && state.lastEvalKind !== 'deriv' && state.lastEvalKind !== 'solve' && rawD.indexOf('=') === -1 && rawD.indexOf('d/dx(') !== 0 && rawD.indexOf('∫(') !== 0;
        state.drawerDrafts.derivExpr = useRawD ? rawD : state.lastRawDeriv.expr;
        state.drawerDrafts.derivX = state.lastRawDeriv.x;
        state.activeDrawer = 'deriv';
      }
      state.modeMenuOpen = false;
      state.rclOpen = false;
      state.stoPending = false;
      renderAll();
    } else if (act === 'open-integral') {
      if (!guardCompToolsMode()) return;
      if (state.activeDrawer === 'integral') {
        state.activeDrawer = null;
      } else {
        var rawI = state.tokens.join('');
        var useRawI = rawI && state.lastEvalKind !== 'integral' && state.lastEvalKind !== 'solve' && rawI.indexOf('=') === -1 && rawI.indexOf('d/dx(') !== 0 && rawI.indexOf('∫(') !== 0;
        state.drawerDrafts.intExpr = useRawI ? rawI : state.lastRawIntegral.expr;
        state.drawerDrafts.intA = state.lastRawIntegral.a;
        state.drawerDrafts.intB = state.lastRawIntegral.b;
        state.activeDrawer = 'integral';
      }
      state.modeMenuOpen = false;
      state.rclOpen = false;
      state.stoPending = false;
      renderAll();
    } else if (act === 'eng-or-i') {
      if (state.mode === 'CMPLX') {
        insertTokens(['i'], false);
      } else if (state.mode === 'COMP' && state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
        if (state.displayMode !== 'eng') {
          state.displayMode = 'eng';
          state.engExpOffset = 0;
        } else if (state.engExpOffset > -15) {
          state.engExpOffset -= 3;
        }
        renderAll();
      } else {
        insertTokens(['*', '1', '0', '^'], state.justEvaluated);
      }
    } else if (act === 'eng-back') {
      if (state.mode === 'COMP' && state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
        if (state.displayMode !== 'eng') {
          state.displayMode = 'eng';
          state.engExpOffset = 3;
        } else if (state.engExpOffset < 15) {
          state.engExpOffset += 3;
        }
        renderAll();
      }
    }
  }

  function findKeyDef(keyId) {
    for (var i = 0; i < SCI_KEYS.length; i += 1) {
      if (SCI_KEYS[i].id === keyId) return SCI_KEYS[i];
    }
    for (var j = 0; j < NUM_KEYS.length; j += 1) {
      if (NUM_KEYS[j].id === keyId) return NUM_KEYS[j];
    }
    return null;
  }

  function switchMode(newMode) {
    state.mode = newMode;
    state.modeMenuOpen = false;
    state.activeDrawer = null;
    state.rclOpen = false;
    state.stoPending = false;
    state.shift = false;
    state.alpha = false;
    state.statusNote = '';
    if (newMode === 'COMP' || newMode === 'CMPLX') {
      state.tokens = [];
      state.cursor = 0;
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
    }
    renderWorkspace();
    renderAll();
  }

  function handleReplay(dir) {
    if (dir === 'left') {
      if (state.mode !== 'COMP' && state.mode !== 'CMPLX') return;
      if (state.justEvaluated) {
        state.justEvaluated = false;
        state.cursor = state.tokens.length;
      } else if (state.cursor > 0) {
        state.cursor -= 1;
      }
      renderAll();
      return;
    }
    if (dir === 'right') {
      if (state.mode !== 'COMP' && state.mode !== 'CMPLX') return;
      if (state.justEvaluated) {
        state.justEvaluated = false;
        state.cursor = 0;
      } else if (state.cursor < state.tokens.length) {
        state.cursor += 1;
      }
      renderAll();
      return;
    }
    if (dir === 'up' || dir === 'down') {
      if (state.mode === 'TABLE') {
        var tw = resultEl.querySelector('.calc-991-table-wrap');
        if (tw) tw.scrollTop += dir === 'down' ? 40 : -40;
        return;
      }
      if (state.history.length === 0) return;
      if (dir === 'up') {
        if (state.historyIdx === -1) state.historyIdx = state.history.length - 1;
        else if (state.historyIdx > 0) state.historyIdx -= 1;
      } else {
        if (state.historyIdx === -1) return;
        if (state.historyIdx < state.history.length - 1) state.historyIdx += 1;
        else {
          state.historyIdx = -1;
          state.tokens = [];
          state.cursor = 0;
          state.lastResult = null;
          state.justEvaluated = false;
          renderAll();
          return;
        }
      }
      var item = state.history[state.historyIdx];
      state.tokens = item.tokens.slice();
      state.cursor = state.tokens.length;
      state.lastResult = item.result;
      state.justEvaluated = true;
      state.statusNote = '';
      renderAll();
    }
  }

  function parseScalarField(rawStr) {
    var trimmed = String(rawStr != null ? rawStr : '').trim();
    if (!trimmed) return { ok: true, value: 0 };
    var res = evaluateExpression(trimmed, { deg: state.deg, vars: state.vars });
    if (!res.ok || typeof res.value !== 'number') {
      return { ok: false, error: res.error || 'Syntax ERROR' };
    }
    return { ok: true, value: res.value };
  }

  function runEqnSolve() {
    var inputs = state.eqnInputs[state.eqnType];
    var nums = [];
    for (var i = 0; i < inputs.length; i += 1) {
      var parsed = parseScalarField(inputs[i]);
      if (!parsed.ok) {
        state.eqnResult = { ok: false, error: parsed.error };
        renderAll();
        return;
      }
      nums.push(parsed.value);
    }
    var out;
    if (state.eqnType === 'linear2') {
      out = solveLinear2x2(nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]);
      out.kind = 'linear2';
    } else if (state.eqnType === 'linear3') {
      out = solveLinear3x3([
        nums.slice(0, 4),
        nums.slice(4, 8),
        nums.slice(8, 12)
      ]);
      out.kind = 'linear3';
    } else if (state.eqnType === 'quad') {
      out = solveQuadraticExact(nums[0], nums[1], nums[2]);
      out.kind = 'quad';
    } else {
      out = solveCubic(nums[0], nums[1], nums[2], nums[3]);
      out.kind = 'cubic';
    }
    state.eqnResult = out;
    renderAll();
  }

  function buildNumericMatrix(key) {
    var dim = state.matDims[key];
    var rawMat = state.matrices[key];
    var mat = [];
    for (var r = 0; r < dim.rows; r += 1) {
      var row = [];
      for (var c = 0; c < dim.cols; c += 1) {
        var parsed = parseScalarField(rawMat[r][c]);
        if (!parsed.ok) return { error: parsed.error };
        row.push(parsed.value);
      }
      mat.push(row);
    }
    return { data: mat };
  }

  function runMatrixOp(op) {
    var needTwo = op === 'add' || op === 'sub' || op === 'mul';
    if (needTwo) {
      var mL = buildNumericMatrix(state.matLeft);
      if (mL.error) {
        state.matResult = { ok: false, error: mL.error };
        renderAll();
        return;
      }
      var mR = buildNumericMatrix(state.matRight);
      if (mR.error) {
        state.matResult = { ok: false, error: mR.error };
        renderAll();
        return;
      }
      var res2 = matrixOp(op, mL.data, mR.data);
      res2.label = state.matLeft + ' ' + op + ' ' + state.matRight;
      state.matResult = res2;
      renderAll();
      return;
    }

    var mA = buildNumericMatrix(state.matActive);
    if (mA.error) {
      state.matResult = { ok: false, error: mA.error };
      renderAll();
      return;
    }
    var res1 = matrixOp(op, mA.data);
    res1.label = op + '(Mat' + state.matActive + ')';
    state.matResult = res1;
    renderAll();
  }

  function buildNumericVector(key) {
    var dim = state.vctDims[key];
    var raw = state.vectors[key];
    var vec = [];
    for (var i = 0; i < dim; i += 1) {
      var parsed = parseScalarField(raw[i]);
      if (!parsed.ok) return { error: parsed.error };
      vec.push(parsed.value);
    }
    return { data: vec };
  }

  function runVectorOp(op) {
    if (op === 'abs') {
      var va = buildNumericVector(state.vctActive);
      if (va.error) {
        state.vctResult = { ok: false, error: va.error };
        renderAll();
        return;
      }
      var r1 = vectorOp('abs', va.data);
      r1.label = 'Abs(Vct' + state.vctActive + ')';
      state.vctResult = r1;
      renderAll();
      return;
    }
    var vL = buildNumericVector(state.vctLeft);
    if (vL.error) {
      state.vctResult = { ok: false, error: vL.error };
      renderAll();
      return;
    }
    var vR = buildNumericVector(state.vctRight);
    if (vR.error) {
      state.vctResult = { ok: false, error: vR.error };
      renderAll();
      return;
    }
    var r2 = vectorOp(op, vL.data, vR.data);
    r2.label = state.vctLeft + ' ' + op + ' ' + state.vctRight;
    state.vctResult = r2;
    renderAll();
  }

  function runTableBuild() {
    var ti = state.tableInputs;
    var s = parseScalarField(ti.start);
    var e = parseScalarField(ti.end);
    var h = parseScalarField(ti.step);
    if (!s.ok || !e.ok || !h.ok) {
      state.tableResult = { ok: false, rows: [], error: 'Syntax ERROR' };
      renderAll();
      return;
    }
    state.tableResult = buildFunctionTable(ti.expr, s.value, e.value, h.value, {
      deg: state.deg,
      vars: state.vars
    });
    renderAll();
  }

  function guardCompToolsMode() {
    if (state.mode === 'COMP') return true;
    state.statusNote = COMP_TOOLS_ONLY_MSG;
    state.activeDrawer = null;
    state.modeMenuOpen = false;
    state.rclOpen = false;
    state.stoPending = false;
    renderAll();
    return false;
  }

  function runDerivDrawer() {
    if (!guardCompToolsMode()) return;
    var dExprEl = drawerEl.querySelector('[data-helper-field="deriv-expr"]');
    var dXEl = drawerEl.querySelector('[data-helper-field="deriv-x"]');
    var dExpr = dExprEl ? dExprEl.value : state.drawerDrafts.derivExpr;
    var dXRaw = dXEl ? dXEl.value : state.drawerDrafts.derivX;
    state.lastRawDeriv = { expr: dExpr, x: dXRaw };
    state.lastEvalKind = 'deriv';
    var dX = parseScalarField(dXRaw);
    if (!dX.ok) {
      state.lastResult = { ok: false, error: dX.error };
      state.justEvaluated = true;
      state.activeDrawer = null;
      renderAll();
      return;
    }
    state.tokens = ['d/dx(', dExpr, ',', dXRaw, ')'];
    state.cursor = state.tokens.length;
    state.lastResult = numericDerivative(dExpr, dX.value, { deg: state.deg, vars: state.vars });
    state.justEvaluated = true;
    state.displayMode = 'exact';
    state.engExpOffset = 0;
    state.activeDrawer = null;
    if (state.lastResult.ok && typeof state.lastResult.value === 'number') {
      state.preAns = state.ans;
      state.ans = state.lastResult.value;
    }
    renderAll();
  }

  function runIntegralDrawer() {
    if (!guardCompToolsMode()) return;
    var iExprEl = drawerEl.querySelector('[data-helper-field="int-expr"]');
    var iAEl = drawerEl.querySelector('[data-helper-field="int-a"]');
    var iBEl = drawerEl.querySelector('[data-helper-field="int-b"]');
    var iExpr = iExprEl ? iExprEl.value : state.drawerDrafts.intExpr;
    var iARaw = iAEl ? iAEl.value : state.drawerDrafts.intA;
    var iBRaw = iBEl ? iBEl.value : state.drawerDrafts.intB;
    state.lastRawIntegral = { expr: iExpr, a: iARaw, b: iBRaw };
    state.lastEvalKind = 'integral';
    var aParsed = parseScalarField(iARaw);
    var bParsed = parseScalarField(iBRaw);
    if (!aParsed.ok || !bParsed.ok) {
      state.lastResult = { ok: false, error: 'Syntax ERROR' };
      state.justEvaluated = true;
      state.activeDrawer = null;
      renderAll();
      return;
    }
    state.tokens = ['∫(', iExpr, ',', iARaw, ',', iBRaw, ')'];
    state.cursor = state.tokens.length;
    state.lastResult = numericIntegral(iExpr, aParsed.value, bParsed.value, { deg: state.deg, vars: state.vars });
    state.justEvaluated = true;
    state.displayMode = 'exact';
    state.engExpOffset = 0;
    state.activeDrawer = null;
    if (state.lastResult.ok && typeof state.lastResult.value === 'number') {
      state.preAns = state.ans;
      state.ans = state.lastResult.value;
    }
    renderAll();
  }

  function runCalcDrawer() {
    if (!guardCompToolsMode()) return;
    var cInputs = drawerEl.querySelectorAll('[data-calc-var]');
    for (var ci = 0; ci < cInputs.length; ci += 1) {
      var vn = cInputs[ci].getAttribute('data-calc-var');
      var vp = parseScalarField(cInputs[ci].value);
      if (!vp.ok) {
        state.lastResult = { ok: false, error: vp.error };
        state.justEvaluated = true;
        state.activeDrawer = null;
        renderAll();
        return;
      }
      state.vars[vn] = vp.value;
    }
    runEvaluation();
  }

  function runSolveDrawer() {
    if (!guardCompToolsMode()) return;
    var sEqEl = drawerEl.querySelector('[data-helper-field="solve-eq"]');
    var sX0El = drawerEl.querySelector('[data-helper-field="solve-x0"]');
    var eqText = sEqEl ? sEqEl.value : state.drawerDrafts.solveEq;
    var x0Raw = sX0El ? sX0El.value : state.drawerDrafts.solveX0;
    state.lastRawSolve = { eq: eqText, x0: x0Raw };
    state.lastEvalKind = 'solve';
    var x0Parsed = parseScalarField(x0Raw);
    if (!x0Parsed.ok) {
      state.lastResult = { ok: false, error: x0Parsed.error };
      state.justEvaluated = true;
      state.activeDrawer = null;
      renderAll();
      return;
    }
    state.tokens = [eqText];
    state.cursor = 1;
    state.lastResult = solveScalarEquation(eqText, x0Parsed.value, { deg: state.deg, vars: state.vars });
    state.justEvaluated = true;
    state.displayMode = 'exact';
    state.engExpOffset = 0;
    state.activeDrawer = null;
    if (state.lastResult.ok && typeof state.lastResult.value === 'number') {
      state.vars.X = state.lastResult.value;
      state.preAns = state.ans;
      state.ans = state.lastResult.value;
    }
    renderAll();
  }

  function onRootClick(e) {
    var target = e.target;
    if (!target || !rootEl.contains(target)) return;

    var btn = target.closest('button');
    if (!btn || !rootEl.contains(btn)) return;

    var action = btn.getAttribute('data-action');
    if (action === 'close') {
      if (typeof options.onClose === 'function') options.onClose();
      return;
    }
    if (action === 'toggle-angle') {
      state.deg = !state.deg;
      renderAll();
      return;
    }
    if (action === 'copy') {
      var txt = getPlainCopyText();
      var prev = '📋 نسخ الناتج';
      if (!txt) {
        if (copyBtn) {
          if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
          copyBtn.classList.remove('is-copied');
          copyBtn.textContent = 'لا يوجد ناتج للنسخ';
          copyFeedbackTimer = setTimeout(function () {
            copyFeedbackTimer = null;
            if (!destroyed && copyBtn) copyBtn.textContent = prev;
          }, 1800);
        }
        return;
      }
      copyTextSafe(txt).then(function (ok) {
        if (destroyed || !copyBtn) return;
        if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
        copyBtn.classList.toggle('is-copied', Boolean(ok));
        copyBtn.textContent = ok ? '✓ تم النسخ' : '⚠️ تعذر النسخ';
        copyFeedbackTimer = setTimeout(function () {
          copyFeedbackTimer = null;
          if (!destroyed && copyBtn) {
            copyBtn.classList.remove('is-copied');
            copyBtn.textContent = prev;
          }
        }, 2200);
      });
      return;
    }
    if (action === 'insert') {
      var val = getInsertable();
      if (val !== null && typeof options.onInsertScalar === 'function') {
        options.onInsertScalar(val);
        if (!destroyed && insertBtn) {
          var prevInsertLabel = '📥 إدخال في خانة الحل';
          if (insertFeedbackTimer) clearTimeout(insertFeedbackTimer);
          insertBtn.textContent = '✓ تم الإدخال';
          insertFeedbackTimer = setTimeout(function () {
            insertFeedbackTimer = null;
            if (!destroyed && insertBtn) insertBtn.textContent = prevInsertLabel;
          }, 1400);
        }
      }
      return;
    }
    if (action === 'close-drawer') {
      state.modeMenuOpen = false;
      state.activeDrawer = null;
      state.rclOpen = false;
      state.stoPending = false;
      renderAll();
      return;
    }
    if (action === 'cmplx-cycle') {
      handleActionSpec({ action: 'cmplx-cycle' }, null);
      return;
    }
    if (action === 'eqn-solve') {
      runEqnSolve();
      return;
    }
    if (action === 'table-run') {
      runTableBuild();
      return;
    }
    if (action === 'run-deriv') {
      runDerivDrawer();
      return;
    }
    if (action === 'run-integral') {
      runIntegralDrawer();
      return;
    }
    if (action === 'run-calc') {
      runCalcDrawer();
      return;
    }
    if (action === 'run-solve') {
      runSolveDrawer();
      return;
    }

    var modeId = btn.getAttribute('data-mode');
    if (modeId) {
      switchMode(modeId);
      return;
    }

    var varPick = btn.getAttribute('data-var-pick');
    if (varPick) {
      if (state.stoPending) {
        storeValueToVar(varPick);
      } else {
        state.rclOpen = false;
        insertTokens([varPick], false);
      }
      return;
    }

    var cmplxTok = btn.getAttribute('data-cmplx-tok');
    if (cmplxTok) {
      insertTokens([cmplxTok], false);
      return;
    }

    var eqnType = btn.getAttribute('data-eqn-type');
    if (eqnType) {
      state.eqnType = eqnType;
      state.eqnResult = null;
      renderWorkspace();
      renderAll();
      return;
    }

    var matTab = btn.getAttribute('data-mat-tab');
    if (matTab) {
      state.matActive = matTab;
      renderWorkspace();
      renderAll();
      return;
    }

    var matOpBtn = btn.getAttribute('data-mat-op');
    if (matOpBtn) {
      runMatrixOp(matOpBtn);
      return;
    }

    var vctTab = btn.getAttribute('data-vct-tab');
    if (vctTab) {
      state.vctActive = vctTab;
      renderWorkspace();
      renderAll();
      return;
    }

    var vctDimBtn = btn.getAttribute('data-vct-dim');
    if (vctDimBtn) {
      state.vctDims[state.vctActive] = Number(vctDimBtn);
      renderWorkspace();
      renderAll();
      return;
    }

    var vctOpBtn = btn.getAttribute('data-vct-op');
    if (vctOpBtn) {
      runVectorOp(vctOpBtn);
      return;
    }

    var keyId = btn.getAttribute('data-key');
    if (!keyId) return;

    if (keyId === 'shift') {
      state.shift = !state.shift;
      if (state.shift) state.alpha = false;
      renderAll();
      return;
    }
    if (keyId === 'alpha') {
      state.alpha = !state.alpha;
      if (state.alpha) state.shift = false;
      renderAll();
      return;
    }
    if (keyId === 'mode') {
      if (state.shift) {
        state.shift = false;
        state.deg = !state.deg;
        renderAll();
      } else {
        state.modeMenuOpen = !state.modeMenuOpen;
        state.activeDrawer = null;
        state.rclOpen = false;
        state.stoPending = false;
        renderAll();
      }
      return;
    }
    if (keyId === 'dr') {
      if (state.shift) {
        state.shift = false;
        reset();
      } else {
        state.deg = !state.deg;
        renderAll();
      }
      return;
    }
    if (keyId === 'left' || keyId === 'right' || keyId === 'up' || keyId === 'down') {
      handleReplay(keyId);
      return;
    }

    var keyDef = findKeyDef(keyId);
    if (!keyDef) return;

    var chosenSpec = keyDef.primary;
    if (state.shift && keyDef.shift) {
      chosenSpec = keyDef.shift;
    } else if (state.alpha && keyDef.alpha) {
      chosenSpec = keyDef.alpha;
    }
    clearModifiers();
    handleActionSpec(chosenSpec, keyDef);
  }

  function onRootInput(e) {
    var el = e.target;
    if (!el || !rootEl.contains(el)) return;
    var helperField = el.getAttribute('data-helper-field');
    if (helperField) {
      if (helperField === 'deriv-expr') state.drawerDrafts.derivExpr = el.value;
      else if (helperField === 'deriv-x') state.drawerDrafts.derivX = el.value;
      else if (helperField === 'int-expr') state.drawerDrafts.intExpr = el.value;
      else if (helperField === 'int-a') state.drawerDrafts.intA = el.value;
      else if (helperField === 'int-b') state.drawerDrafts.intB = el.value;
      else if (helperField === 'solve-eq') state.drawerDrafts.solveEq = el.value;
      else if (helperField === 'solve-x0') state.drawerDrafts.solveX0 = el.value;
      return;
    }
    var calcVar = el.getAttribute('data-calc-var');
    if (calcVar) {
      state.drawerDrafts.calcVars[calcVar] = el.value;
      return;
    }
    var eqnIdx = el.getAttribute('data-eqn-idx');
    if (eqnIdx !== null) {
      state.eqnInputs[state.eqnType][Number(eqnIdx)] = el.value;
      return;
    }
    var matCell = el.getAttribute('data-mat-cell');
    if (matCell !== null) {
      var parts = matCell.split(',');
      state.matrices[state.matActive][Number(parts[0])][Number(parts[1])] = el.value;
      return;
    }
    var vctCell = el.getAttribute('data-vct-cell');
    if (vctCell !== null) {
      state.vectors[state.vctActive][Number(vctCell)] = el.value;
      return;
    }
    var tblField = el.getAttribute('data-table-field');
    if (tblField) {
      state.tableInputs[tblField] = el.value;
    }
  }

  function onRootChange(e) {
    var el = e.target;
    if (!el || !rootEl.contains(el)) return;
    var matDim = el.getAttribute('data-mat-dim');
    if (matDim) {
      state.matDims[state.matActive][matDim] = Number(el.value);
      renderWorkspace();
      renderAll();
      return;
    }
    var matPair = el.getAttribute('data-mat-pair');
    if (matPair === 'left') {
      state.matLeft = el.value;
      renderWorkspace();
      return;
    }
    if (matPair === 'right') {
      state.matRight = el.value;
      renderWorkspace();
      return;
    }
    var vctPair = el.getAttribute('data-vct-pair');
    if (vctPair === 'left') {
      state.vctLeft = el.value;
      renderWorkspace();
      return;
    }
    if (vctPair === 'right') {
      state.vctRight = el.value;
      renderWorkspace();
    }
  }

  function onKeyDown(e) {
    if (destroyed) return;
    var active = document.activeElement;
    if (!active || !rootEl.contains(active)) return;
    var tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.key === 'Enter') {
        if (active.hasAttribute('data-eqn-idx')) {
          e.preventDefault();
          runEqnSolve();
        } else if (active.hasAttribute('data-table-field')) {
          e.preventDefault();
          runTableBuild();
        } else if (active.hasAttribute('data-calc-var')) {
          e.preventDefault();
          runCalcDrawer();
        } else if (active.hasAttribute('data-helper-field')) {
          var hf = active.getAttribute('data-helper-field');
          if (hf === 'deriv-expr' || hf === 'deriv-x') {
            e.preventDefault();
            runDerivDrawer();
          } else if (hf === 'int-expr' || hf === 'int-a' || hf === 'int-b') {
            e.preventDefault();
            runIntegralDrawer();
          } else if (hf === 'solve-eq' || hf === 'solve-x0') {
            e.preventDefault();
            runSolveDrawer();
          }
        }
      }
      return;
    }

    var k = e.key;
    if (k === 'Escape') {
      e.preventDefault();
      if (state.modeMenuOpen || state.activeDrawer || state.rclOpen || state.stoPending) {
        state.modeMenuOpen = false;
        state.activeDrawer = null;
        state.rclOpen = false;
        state.stoPending = false;
        renderAll();
      } else if (typeof options.onClose === 'function') {
        options.onClose();
      }
      return;
    }

    if (tag === 'BUTTON' && (k === 'Enter' || k === ' ')) {
      return;
    }

    if (state.mode !== 'COMP' && state.mode !== 'CMPLX') return;

    if (/^[0-9]$/.test(k) || k === '.' || k === '(' || k === ')' || k === ',') {
      e.preventDefault();
      insertTokens([k], false);
    } else if (k === '+' || k === '-' || k === '*' || k === '/' || k === '^') {
      e.preventDefault();
      insertTokens([k], true);
    } else if (k === 'Enter' || k === '=') {
      e.preventDefault();
      runEvaluation();
    } else if (k === 'Backspace') {
      e.preventDefault();
      handleActionSpec({ action: 'del' }, null);
    } else if (k === 'Delete') {
      e.preventDefault();
      handleActionSpec({ action: 'ac' }, null);
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      handleReplay('left');
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      handleReplay('right');
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      handleReplay('up');
    } else if (k === 'ArrowDown') {
      e.preventDefault();
      handleReplay('down');
    }
  }

  rootEl.addEventListener('click', onRootClick);
  rootEl.addEventListener('input', onRootInput);
  rootEl.addEventListener('change', onRootChange);
  rootEl.addEventListener('keydown', onKeyDown);

  renderWorkspace();
  renderAll();

  function focus() {
    if (!destroyed && rootEl && typeof rootEl.focus === 'function') {
      rootEl.focus();
    }
  }

  function reset() {
    if (insertFeedbackTimer) {
      clearTimeout(insertFeedbackTimer);
      insertFeedbackTimer = null;
    }
    if (copyFeedbackTimer) {
      clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = null;
    }
    if (insertBtn) insertBtn.textContent = '📥 إدخال في خانة الحل';
    if (copyBtn) {
      copyBtn.classList.remove('is-copied');
      copyBtn.textContent = '📋 نسخ الناتج';
    }
    state = buildDefaultState();
    renderWorkspace();
    renderAll();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (insertFeedbackTimer) {
      clearTimeout(insertFeedbackTimer);
      insertFeedbackTimer = null;
    }
    if (copyFeedbackTimer) {
      clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = null;
    }
    rootEl.removeEventListener('click', onRootClick);
    rootEl.removeEventListener('input', onRootInput);
    rootEl.removeEventListener('change', onRootChange);
    rootEl.removeEventListener('keydown', onKeyDown);
    containerEl.innerHTML = '';
  }

  return {
    getInsertable: getInsertable,
    refreshInsertState: refreshInsertState,
    focus: focus,
    reset: reset,
    destroy: destroy
  };
}
