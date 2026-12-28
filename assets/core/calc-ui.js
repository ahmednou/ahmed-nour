// Pure ES2019 Casio fx-991ES PLUS UI widget (2D V.P.A.M. Box Tree + LCD-only Modes).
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
  evaluateMatrixExpression,
  evaluateVectorExpression,
  buildFunctionTable
} from './calc-engine.js?v=20261228a';

var VAR_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

var SCAN_SKIP_KEYWORDS = [
  'nthRoot', 'PreAns', 'arcsin', 'arccos', 'arctan',
  'asinh', 'acosh', 'atanh', 'log10', 'Conjg', 'conjg',
  'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan',
  'sqrt', 'cbrt', 'Ans', 'Pol', 'Rec', 'abs', 'dms',
  'exp', 'log', 'sin', 'cos', 'tan', 'nPr', 'nCr',
  'arg', 'ln', 'pi', 'PI', 'MatA', 'MatB', 'MatC', 'MatAns',
  'VctA', 'VctB', 'VctC', 'VctAns', 'det', 'Trn', 'Dot'
];

var SCI_KEYS = [
  { id: 'calc', label: 'CALC', shiftLbl: 'SOLVE', alphaLbl: '=', primary: { action: 'calc-prompt' }, shift: { action: 'solve-prompt' }, alpha: { token: '=' } },
  { id: 'integral', label: '∫dx', shiftLbl: 'd/dx', alphaLbl: ',', primary: { tpl: 'int' }, shift: { tpl: 'deriv' }, alpha: { token: ',' } },
  { id: 'xinv', label: 'x⁻¹', shiftLbl: 'x!', alphaLbl: 'Pre', primary: { token: '^-1' }, shift: { token: '!' }, alpha: { token: 'PreAns' } },
  {
    id: 'frac',
    label: 'a/b',
    labelHtml: '<span class="calc-key-frac-ico" aria-hidden="true"><span class="calc-key-frac-top"></span><span class="calc-key-frac-bar"></span><span class="calc-key-frac-bot"></span></span>',
    ariaLabel: 'كسر',
    shiftLbl: 'ˣ√',
    alphaLbl: '',
    primary: { tpl: 'frac' },
    shift: { tpl: 'nthroot' },
    alpha: null
  },
  { id: 'sqrt', label: '√', shiftLbl: '∛', alphaLbl: '', primary: { tpl: 'sqrt' }, shift: { tpl: 'cbrt' }, alpha: null },
  { id: 'sq', label: 'x²', shiftLbl: 'x³', alphaLbl: '', primary: { token: '^2' }, shift: { token: '^3' }, alpha: null },

  { id: 'pow', label: 'xⁿ', shiftLbl: 'Pol', alphaLbl: '∠', primary: { tpl: 'pow' }, shift: { token: 'Pol(' }, alpha: { token: '∠' } },
  { id: 'log', label: 'log', shiftLbl: '10ˣ', alphaLbl: '', primary: { token: 'log(' }, shift: { tpl: 'pow10' }, alpha: null },
  { id: 'ln', label: 'ln', shiftLbl: 'eˣ', alphaLbl: 'e', primary: { token: 'ln(' }, shift: { tpl: 'powe' }, alpha: { token: 'e' } },
  { id: 'npr', label: 'nPr', shiftLbl: 'nCr', alphaLbl: 'Cnjg', primary: { token: 'nPr' }, shift: { token: 'nCr' }, alpha: { token: 'Conjg(' } },
  { id: 'abs', label: 'Abs', shiftLbl: 'Rec', alphaLbl: 'arg', primary: { token: 'abs(' }, shift: { token: 'Rec(' }, alpha: { token: 'arg(' } },
  { id: 'eng', label: 'ENG', shiftLbl: '←ENG', alphaLbl: 'i', primary: { action: 'eng-or-i' }, shift: { action: 'eng-back' }, alpha: { token: 'i' } },

  { id: 'neg', label: '(-)', shiftLbl: '∠', alphaLbl: 'A', primary: { token: '-' }, shift: { token: '∠' }, alpha: { token: 'A' }, varName: 'A' },
  { id: 'dms', label: '°′″', shiftLbl: '←DMS', alphaLbl: 'B', primary: { action: 'dms' }, shift: { action: 'dms-force' }, alpha: { token: 'B' }, varName: 'B' },
  { id: 'hyp', label: 'hyp', shiftLbl: 'hyp⁻¹', alphaLbl: 'C', primary: { action: 'toggle-hyp' }, shift: { action: 'toggle-hyp-inv' }, alpha: { token: 'C' }, varName: 'C' },
  { id: 'sin', label: 'sin', shiftLbl: 'sin⁻¹', alphaLbl: 'D', primary: { trig: 'sin' }, shift: { trig: 'asin' }, alpha: { token: 'D' }, varName: 'D' },
  { id: 'cos', label: 'cos', shiftLbl: 'cos⁻¹', alphaLbl: 'E', primary: { trig: 'cos' }, shift: { trig: 'acos' }, alpha: { token: 'E' }, varName: 'E' },
  { id: 'tan', label: 'tan', shiftLbl: 'tan⁻¹', alphaLbl: 'F', primary: { trig: 'tan' }, shift: { trig: 'atan' }, alpha: { token: 'F' }, varName: 'F' },

  { id: 'sto_rcl', label: 'RCL', shiftLbl: 'STO', alphaLbl: '', primary: { action: 'toggle-rcl' }, shift: { action: 'toggle-sto' }, alpha: null },
  { id: 'logab', label: 'logₐb', shiftLbl: 'x!', alphaLbl: '', primary: { tpl: 'logab' }, shift: { token: '!' }, alpha: null },
  { id: 'lparen', label: '(', shiftLbl: '', alphaLbl: '', primary: { token: '(' }, shift: { token: '(' }, alpha: null },
  { id: 'rparen', label: ')', shiftLbl: ',', alphaLbl: 'X', primary: { token: ')' }, shift: { token: ',' }, alpha: { token: 'X' }, varName: 'X' },
  { id: 'sd', label: 'S⇔D', shiftLbl: '', alphaLbl: 'Y', primary: { action: 'toggle-sd' }, shift: { action: 'toggle-sd' }, alpha: { token: 'Y' }, varName: 'Y' },
  { id: 'mplus', label: 'M+', shiftLbl: 'M−', alphaLbl: 'M', primary: { action: 'm-plus' }, shift: { action: 'm-minus' }, alpha: { token: 'M' }, varName: 'M' }
];

var NUM_KEYS = [
  { id: '7', label: '7', cls: 'is-num', primary: { token: '7' } },
  { id: '8', label: '8', cls: 'is-num', primary: { token: '8' } },
  { id: '9', label: '9', cls: 'is-num', primary: { token: '9' } },
  { id: 'del', label: 'DEL', cls: 'is-delac', primary: { action: 'del' }, shift: { action: 'del' } },
  { id: 'ac', label: 'AC', cls: 'is-delac', shiftLbl: 'OFF', primary: { action: 'ac' }, shift: { action: 'off' } },

  { id: '4', label: '4', cls: 'is-num', shiftLbl: 'MATRIX', primary: { token: '4' }, shift: { action: 'menu-matrix' } },
  { id: '5', label: '5', cls: 'is-num', shiftLbl: 'VECTOR', primary: { token: '5' }, shift: { action: 'menu-vector' } },
  { id: '6', label: '6', cls: 'is-num', primary: { token: '6' } },
  { id: 'mul', label: '×', cls: 'is-op', primary: { token: '*' } },
  { id: 'div', label: '÷', cls: 'is-op', primary: { token: '÷' } },

  { id: '1', label: '1', cls: 'is-num', primary: { token: '1' } },
  { id: '2', label: '2', cls: 'is-num', shiftLbl: 'CMPLX', primary: { token: '2' }, shift: { action: 'menu-cmplx' } },
  { id: '3', label: '3', cls: 'is-num', primary: { token: '3' } },
  { id: 'add', label: '+', cls: 'is-op', primary: { token: '+' } },
  { id: 'sub', label: '−', cls: 'is-op', primary: { token: '-' } },

  { id: '0', label: '0', cls: 'is-num', shiftLbl: 'PreAns', primary: { token: '0' }, shift: { token: 'PreAns' } },
  { id: 'dot', label: '.', cls: 'is-num', primary: { token: '.' } },
  { id: 'exp10', label: '×10ˣ', cls: 'is-num', shiftLbl: 'π', alphaLbl: 'e', primary: { tokens: ['*', '1', '0', '^'] }, shift: { token: 'π' }, alpha: { token: 'e' } },
  { id: 'ans', label: 'Ans', cls: 'is-op', shiftLbl: '%', primary: { token: 'Ans' }, shift: { token: '%' } },
  { id: 'eq', label: '=', cls: 'is-equals', primary: { action: 'equals' }, shift: { action: 'equals' } }
];

var MAT_DIM_PRESETS = [
  { id: '1', label: '1:3×3', rows: 3, cols: 3 },
  { id: '2', label: '2:3×2', rows: 3, cols: 2 },
  { id: '3', label: '3:3×1', rows: 3, cols: 1 },
  { id: '4', label: '4:2×3', rows: 2, cols: 3 },
  { id: '5', label: '5:2×2', rows: 2, cols: 2 },
  { id: '6', label: '6:2×1', rows: 2, cols: 1 },
  { id: '7', label: '7:1×3', rows: 1, cols: 3 },
  { id: '8', label: '8:1×2', rows: 1, cols: 2 },
  { id: '9', label: '9:1×1', rows: 1, cols: 1 }
];

function escapeHtml(str) {
  return String(str != null ? str : '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatNumCompact(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'Error';
  if (Math.abs(n) < 1e-12) return '0';
  var r = Number(n.toPrecision(10));
  var str = String(r);
  if (str.indexOf('e') === -1 && str.indexOf('E') === -1) return str;
  if (Math.abs(r) >= 1e-12 && Math.abs(r) < 1e14) {
    return r.toFixed(12).replace(/\.?0+$/, '');
  }
  return str;
}

function formatEngNotation(val, stepOffset) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (val === 0) return '0×10^0';
  var absV = Math.abs(val);
  var exp3 = Math.floor(Math.log10(absV) / 3) * 3 + (stepOffset || 0);
  var mant = val / Math.pow(10, exp3);
  return formatNumCompact(mant) + '×10^' + exp3;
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

// ---------- 2D Box Tree (AST) Helpers ----------
function makeAtom(tok) {
  return { type: 'atom', tok: tok };
}

function getSlotOrder(node) {
  if (!node || node.type === 'atom') return [];
  if (node.type === 'frac') return ['num', 'den'];
  if (node.type === 'sqrt' || node.type === 'cbrt') return ['rad'];
  if (node.type === 'nthroot') return ['deg', 'rad'];
  if (node.type === 'pow') return ['base', 'exp'];
  if (node.type === 'logab') return ['base', 'arg'];
  if (node.type === 'int') return ['lower', 'upper', 'expr'];
  if (node.type === 'deriv') return ['expr', 'xVal'];
  return [];
}

function cloneList(list) {
  return list.map(function (n) {
    if (n.type === 'atom') return { type: 'atom', tok: n.tok };
    var copy = { type: n.type };
    var keys = getSlotOrder(n);
    for (var i = 0; i < keys.length; i += 1) {
      copy[keys[i]] = cloneList(n[keys[i]]);
    }
    return copy;
  });
}

function isAtomSimple(tok) {
  if (!tok) return false;
  if (/^[0-9.]$/.test(tok)) return true;
  if (tok === 'π' || tok === 'e' || tok === 'Ans' || tok === 'PreAns' || tok === 'i') return true;
  if (/^[A-FXYMx]$/.test(tok)) return true;
  return false;
}

function listToExpr(list, ctx) {
  var out = '';
  for (var i = 0; i < list.length; i += 1) {
    var n = list[i];
    if (n.type === 'atom') {
      out += n.tok;
      continue;
    }
    if (n.type === 'frac') {
      var numS = listToExpr(n.num, ctx);
      var denS = listToExpr(n.den, ctx);
      if (!numS.trim() || !denS.trim()) throw new Error('Syntax ERROR');
      out += '((' + numS + ')/(' + denS + '))';
    } else if (n.type === 'sqrt') {
      var r1 = listToExpr(n.rad, ctx);
      if (!r1.trim()) throw new Error('Syntax ERROR');
      out += 'sqrt(' + r1 + ')';
    } else if (n.type === 'cbrt') {
      var r2 = listToExpr(n.rad, ctx);
      if (!r2.trim()) throw new Error('Syntax ERROR');
      out += 'cbrt(' + r2 + ')';
    } else if (n.type === 'nthroot') {
      var degS = listToExpr(n.deg, ctx);
      var radS = listToExpr(n.rad, ctx);
      if (!degS.trim() || !radS.trim()) throw new Error('Syntax ERROR');
      out += 'nthRoot(' + degS + ',' + radS + ')';
    } else if (n.type === 'pow') {
      var bS = listToExpr(n.base, ctx);
      var eS = listToExpr(n.exp, ctx);
      if (!bS.trim() || !eS.trim()) throw new Error('Syntax ERROR');
      out += '((' + bS + ')^(' + eS + '))';
    } else if (n.type === 'logab') {
      var lb = listToExpr(n.base, ctx);
      var la = listToExpr(n.arg, ctx);
      if (!lb.trim() || !la.trim()) throw new Error('Syntax ERROR');
      out += 'log(' + lb + ',' + la + ')';
    } else if (n.type === 'int') {
      var iExpr = listToExpr(n.expr, ctx);
      var iLow = listToExpr(n.lower, ctx);
      var iHigh = listToExpr(n.upper, ctx);
      if (!iExpr.trim() || !iLow.trim() || !iHigh.trim()) throw new Error('Syntax ERROR');
      var rLow = evaluateExpression(iLow, ctx);
      var rHigh = evaluateExpression(iHigh, ctx);
      if (!rLow.ok || !rHigh.ok) throw new Error(rLow.error || rHigh.error || 'Math ERROR');
      var iRes = numericIntegral(iExpr, rLow.value, rHigh.value, ctx);
      if (!iRes.ok) throw new Error(iRes.error || 'Math ERROR');
      out += '(' + String(iRes.value) + ')';
    } else if (n.type === 'deriv') {
      var dExpr = listToExpr(n.expr, ctx);
      var dAt = listToExpr(n.xVal, ctx);
      if (!dExpr.trim() || !dAt.trim()) throw new Error('Syntax ERROR');
      var rAt = evaluateExpression(dAt, ctx);
      if (!rAt.ok) throw new Error(rAt.error || 'Math ERROR');
      var dRes = numericDerivative(dExpr, rAt.value, ctx);
      if (!dRes.ok) throw new Error(dRes.error || 'Math ERROR');
      out += '(' + String(dRes.value) + ')';
    }
  }
  return out;
}

function listToDisplayExpr(list) {
  var out = '';
  for (var i = 0; i < list.length; i += 1) {
    var n = list[i];
    if (n.type === 'atom') {
      out += n.tok;
    } else if (n.type === 'frac') {
      out += '(' + listToDisplayExpr(n.num) + ')/(' + listToDisplayExpr(n.den) + ')';
    } else if (n.type === 'sqrt') {
      out += '√(' + listToDisplayExpr(n.rad) + ')';
    } else if (n.type === 'cbrt') {
      out += '∛(' + listToDisplayExpr(n.rad) + ')';
    } else if (n.type === 'nthroot') {
      out += '(' + listToDisplayExpr(n.deg) + ')ⁿ√(' + listToDisplayExpr(n.rad) + ')';
    } else if (n.type === 'pow') {
      out += '(' + listToDisplayExpr(n.base) + ')^(' + listToDisplayExpr(n.exp) + ')';
    } else if (n.type === 'logab') {
      out += 'log(' + listToDisplayExpr(n.base) + ',' + listToDisplayExpr(n.arg) + ')';
    } else if (n.type === 'int') {
      out += '∫(' + listToDisplayExpr(n.expr) + ',' + listToDisplayExpr(n.lower) + ',' + listToDisplayExpr(n.upper) + ')';
    } else if (n.type === 'deriv') {
      out += 'd/dx(' + listToDisplayExpr(n.expr) + ',' + listToDisplayExpr(n.xVal) + ')';
    }
  }
  return out;
}

function getListAtPath(rootList, path) {
  var curr = rootList;
  for (var i = 0; i < path.length; i += 1) {
    var seg = path[i];
    curr = curr[seg.idx][seg.slot];
  }
  return curr;
}

function pathsEqual(a, b) {
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i += 1) {
    if (a[i].idx !== b[i].idx || a[i].slot !== b[i].slot) return false;
  }
  return true;
}

function encodePath(path) {
  return path.map(function (s) { return s.idx + ':' + s.slot; }).join('|');
}

function decodePath(str) {
  if (!str) return [];
  return str.split('|').map(function (part) {
    var bits = part.split(':');
    return { idx: Number(bits[0]), slot: bits[1] };
  });
}

function extractVarsFromList(list) {
  var s = listToDisplayExpr(list);
  var found = [];
  var seen = {};
  var i = 0;
  while (i < s.length) {
    var ch = s[i];
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      var matched = null;
      for (var k = 0; k < SCAN_SKIP_KEYWORDS.length; k += 1) {
        var kw = SCAN_SKIP_KEYWORDS[k];
        if (s.slice(i, i + kw.length) === kw) {
          matched = kw;
          break;
        }
      }
      if (matched) {
        i += matched.length;
        continue;
      }
      if (ch === 'e' || ch === 'i') {
        i += 1;
        continue;
      }
      var vk = ch === 'x' ? 'X' : ch;
      if (VAR_NAMES.indexOf(vk) !== -1 && !seen[vk]) {
        seen[vk] = true;
        found.push(vk);
      }
    }
    i += 1;
  }
  if (found.length === 0) found.push('X');
  return found;
}

function buildDefaultState() {
  return {
    mode: 'COMP', // 'COMP' | 'CMPLX' | 'EQN' | 'MATRIX' | 'VECTOR' | 'TABLE'
    deg: true,
    shift: false,
    alpha: false,
    hypMode: null, // null | 'hyp' | 'inv'
    stoPending: false,
    rclOpen: false,
    lcdMenu: null, // null | 'mode' | 'cmplx' | 'matrix' | 'vector' | 'mat-pick' | 'mat-dim' | 'vct-pick' | 'vct-dim'
    matPickPurpose: 'dim',
    vctPickPurpose: 'dim',
    ast: [],
    cursorPath: [],
    cursorIdx: 0,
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
    promptFlow: null,
    // EQN LCD state
    eqnSubScreen: 'type', // 'type' | 'grid' | 'result'
    eqnType: 'quad',
    eqnCellIdx: 0,
    eqnEditAst: [],
    eqnEditPath: [],
    eqnEditCursor: 0,
    eqnInputs: {
      linear2: ['2', '1', '5', '1', '-1', '1'],
      linear3: ['1', '1', '1', '6', '2', '-1', '1', '3', '1', '2', '-1', '2'],
      quad: ['1', '-2', '-1'],
      cubic: ['1', '-6', '11', '-6']
    },
    eqnResult: null,
    eqnExact: true,
    // MATRIX LCD state
    matSubScreen: 'calc', // 'edit' | 'calc'
    matActive: 'A',
    matRow: 0,
    matCol: 0,
    matEditAst: [],
    matEditPath: [],
    matEditCursor: 0,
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
    matAns: null,
    matCalcAst: [],
    matCalcCursor: 0,
    matResult: null,
    matExact: true,
    // VECTOR LCD state
    vctSubScreen: 'calc', // 'edit' | 'calc'
    vctActive: 'A',
    vctIdx: 0,
    vctEditAst: [],
    vctEditPath: [],
    vctEditCursor: 0,
    vctDims: { A: 3, B: 3, C: 3 },
    vectors: {
      A: ['1', '0', '0'],
      B: ['0', '1', '0'],
      C: ['0', '0', '0']
    },
    vctAns: null,
    vctCalcAst: [],
    vctCalcCursor: 0,
    vctResult: null,
    vctExact: true,
    // TABLE LCD state
    tableSubScreen: 'fx', // 'fx' | 'start' | 'end' | 'step' | 'view'
    tableFxAst: [makeAtom('X'), makeAtom('^2'), makeAtom('+'), makeAtom('1')],
    tableFxPath: [],
    tableFxCursor: 4,
    tableEditAst: [],
    tableEditCursor: 0,
    tableParams: { start: '0', end: '3', step: '1' },
    tableResult: null
  };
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
  var COMP_MEM_ONLY_MSG = '\u2066M+ / STO\u2069 متاح في وضع \u2066COMP\u2069 فقط';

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
          '<div data-role="lcd-main" style="display:flex;flex-direction:column;flex:1;justify-content:space-between;gap:4px;"></div>' +
        '</div>' +
      '</div>' +
      '<div class="calc-991-actions">' +
        '<button type="button" class="calc-991-action-btn" data-action="copy">📋 نسخ الناتج</button>' +
        (showInsert
          ? '<button type="button" class="calc-991-action-btn is-primary" data-action="insert" disabled>📥 إدخال في خانة الحل</button>'
          : '') +
      '</div>' +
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
  var lcdMainEl = rootEl.querySelector('[data-role="lcd-main"]');
  var workspaceEl = rootEl.querySelector('[data-role="workspace"]');
  var copyBtn = rootEl.querySelector('[data-action="copy"]');
  var insertBtn = rootEl.querySelector('[data-action="insert"]');
  var shiftBtn = rootEl.querySelector('[data-key="shift"]');
  var alphaBtn = rootEl.querySelector('[data-key="alpha"]');

  function renderKeypad() {
    var out = '<div class="calc-991-sci-grid">';
    for (var i = 0; i < SCI_KEYS.length; i += 1) {
      var k = SCI_KEYS[i];
      out += '<div class="calc-991-keywrap"><div class="calc-991-sublabels">' +
        (k.shiftLbl ? '<span class="calc-991-lbl-shift">' + escapeHtml(k.shiftLbl) + '</span>' : '') +
        (k.alphaLbl ? '<span class="calc-991-lbl-alpha">' + escapeHtml(k.alphaLbl) + '</span>' : '') +
        '</div><button type="button" class="calc-991-key" data-key="' + escapeHtml(k.id) + '"' +
        (k.ariaLabel ? ' aria-label="' + escapeHtml(k.ariaLabel) + '"' : '') + '>' +
        (k.labelHtml ? k.labelHtml : escapeHtml(k.label)) + '</button></div>';
    }
    out += '</div><div class="calc-991-num-grid" style="margin-top:6px;">';
    for (var j = 0; j < NUM_KEYS.length; j += 1) {
      var nk = NUM_KEYS[j];
      out += '<div class="calc-991-keywrap"><div class="calc-991-sublabels">' +
        (nk.shiftLbl ? '<span class="calc-991-lbl-shift">' + escapeHtml(nk.shiftLbl) + '</span>' : '') +
        (nk.alphaLbl ? '<span class="calc-991-lbl-alpha">' + escapeHtml(nk.alphaLbl) + '</span>' : '') +
        '</div><button type="button" class="calc-991-key ' + nk.cls + '" data-key="' + escapeHtml(nk.id) + '">' + escapeHtml(nk.label) + '</button></div>';
    }
    out += '</div>';
    workspaceEl.innerHTML = out;
  }

  function renderAtomHtml(tok) {
    if (tok === '*') return '×';
    if (tok === '^2') return '<sup>2</sup>';
    if (tok === '^3') return '<sup>3</sup>';
    if (tok === '^-1') return '<sup>-1</sup>';
    if (tok === 'nPr') return '<span class="calc-op-comb">P</span>';
    if (tok === 'nCr') return '<span class="calc-op-comb">C</span>';
    if (tok === 'asin(') return 'sin<sup>-1</sup>(';
    if (tok === 'acos(') return 'cos<sup>-1</sup>(';
    if (tok === 'atan(') return 'tan<sup>-1</sup>(';
    if (tok === 'asinh(') return 'sinh<sup>-1</sup>(';
    if (tok === 'acosh(') return 'cosh<sup>-1</sup>(';
    if (tok === 'atanh(') return 'tanh<sup>-1</sup>(';
    return escapeHtml(tok);
  }

  function renderAstListHtml(list, path, activePath, activeIdx, showCursor) {
    var isHere = showCursor && pathsEqual(path, activePath);
    var enc = encodePath(path);
    if (list.length === 0) {
      if (path.length > 0) {
        return '<span class="casio-slot is-empty' + (isHere ? ' is-active-slot' : '') + '" data-slot-path="' + escapeHtml(enc) + '" data-slot-idx="0">' +
          (isHere ? '<span class="calc-991-cursor" aria-hidden="true"></span>' : '<span class="casio-slot-ph">&nbsp;</span>') +
        '</span>';
      }
      return isHere ? '<span class="calc-991-cursor" aria-hidden="true"></span>' : '';
    }

    var inner = '';
    for (var i = 0; i <= list.length; i += 1) {
      if (isHere && activeIdx === i) {
        inner += '<span class="calc-991-cursor" aria-hidden="true"></span>';
      }
      if (i === list.length) break;
      var n = list[i];
      if (n.type === 'atom') {
        inner += renderAtomHtml(n.tok);
      } else if (n.type === 'frac') {
        var pNum = path.concat([{ idx: i, slot: 'num' }]);
        var pDen = path.concat([{ idx: i, slot: 'den' }]);
        inner += '<span class="casio-frac">' +
          '<span class="casio-frac-num" data-slot-path="' + escapeHtml(encodePath(pNum)) + '" data-slot-idx="' + n.num.length + '">' + renderAstListHtml(n.num, pNum, activePath, activeIdx, showCursor) + '</span>' +
          '<span class="casio-frac-den" data-slot-path="' + escapeHtml(encodePath(pDen)) + '" data-slot-idx="' + n.den.length + '">' + renderAstListHtml(n.den, pDen, activePath, activeIdx, showCursor) + '</span>' +
        '</span>';
      } else if (n.type === 'sqrt' || n.type === 'cbrt') {
        var pRad = path.concat([{ idx: i, slot: 'rad' }]);
        var degSup = n.type === 'cbrt' ? '<sup style="font-size:0.65em;margin-right:-2px;">3</sup>' : '';
        inner += '<span class="casio-sqrt">' + degSup + '<span class="casio-sqrt-sym">√</span><span class="casio-sqrt-body" data-slot-path="' + escapeHtml(encodePath(pRad)) + '" data-slot-idx="' + n.rad.length + '">' + renderAstListHtml(n.rad, pRad, activePath, activeIdx, showCursor) + '</span></span>';
      } else if (n.type === 'nthroot') {
        var pDeg = path.concat([{ idx: i, slot: 'deg' }]);
        var pNRad = path.concat([{ idx: i, slot: 'rad' }]);
        inner += '<span class="casio-sqrt"><span class="casio-sqrt-deg" data-slot-path="' + escapeHtml(encodePath(pDeg)) + '" data-slot-idx="' + n.deg.length + '">' + renderAstListHtml(n.deg, pDeg, activePath, activeIdx, showCursor) + '</span><span class="casio-sqrt-sym">√</span><span class="casio-sqrt-body" data-slot-path="' + escapeHtml(encodePath(pNRad)) + '" data-slot-idx="' + n.rad.length + '">' + renderAstListHtml(n.rad, pNRad, activePath, activeIdx, showCursor) + '</span></span>';
      } else if (n.type === 'pow') {
        var pBase = path.concat([{ idx: i, slot: 'base' }]);
        var pExp = path.concat([{ idx: i, slot: 'exp' }]);
        inner += '<span class="casio-pow"><span class="casio-pow-base" data-slot-path="' + escapeHtml(encodePath(pBase)) + '" data-slot-idx="' + n.base.length + '">' + renderAstListHtml(n.base, pBase, activePath, activeIdx, showCursor) + '</span><span class="casio-pow-exp" data-slot-path="' + escapeHtml(encodePath(pExp)) + '" data-slot-idx="' + n.exp.length + '">' + renderAstListHtml(n.exp, pExp, activePath, activeIdx, showCursor) + '</span></span>';
      } else if (n.type === 'logab') {
        var pLB = path.concat([{ idx: i, slot: 'base' }]);
        var pLA = path.concat([{ idx: i, slot: 'arg' }]);
        inner += '<span class="casio-logab"><span>log</span><span class="casio-logab-base" data-slot-path="' + escapeHtml(encodePath(pLB)) + '" data-slot-idx="' + n.base.length + '">' + renderAstListHtml(n.base, pLB, activePath, activeIdx, showCursor) + '</span><span>(</span><span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pLA)) + '" data-slot-idx="' + n.arg.length + '">' + renderAstListHtml(n.arg, pLA, activePath, activeIdx, showCursor) + '</span><span>)</span></span>';
      } else if (n.type === 'int') {
        var pLow = path.concat([{ idx: i, slot: 'lower' }]);
        var pUp = path.concat([{ idx: i, slot: 'upper' }]);
        var pIExpr = path.concat([{ idx: i, slot: 'expr' }]);
        inner += '<span class="casio-int">' +
          '<span class="casio-int-left"><span class="casio-int-sym">∫</span><span class="casio-int-limits">' +
            '<span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pUp)) + '" data-slot-idx="' + n.upper.length + '">' + renderAstListHtml(n.upper, pUp, activePath, activeIdx, showCursor) + '</span>' +
            '<span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pLow)) + '" data-slot-idx="' + n.lower.length + '">' + renderAstListHtml(n.lower, pLow, activePath, activeIdx, showCursor) + '</span>' +
          '</span></span>' +
          '<span>(</span><span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pIExpr)) + '" data-slot-idx="' + n.expr.length + '">' + renderAstListHtml(n.expr, pIExpr, activePath, activeIdx, showCursor) + '</span><span>)dx</span>' +
        '</span>';
      } else if (n.type === 'deriv') {
        var pDExpr = path.concat([{ idx: i, slot: 'expr' }]);
        var pDX = path.concat([{ idx: i, slot: 'xVal' }]);
        inner += '<span class="casio-deriv">' +
          '<span class="casio-frac" style="font-size:0.78em;"><span class="casio-frac-num" style="min-width:12px;">d</span><span class="casio-frac-den" style="min-width:12px;">dx</span></span>' +
          '<span>(</span><span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pDExpr)) + '" data-slot-idx="' + n.expr.length + '">' + renderAstListHtml(n.expr, pDExpr, activePath, activeIdx, showCursor) + '</span><span>)</span>' +
          '<span class="casio-deriv-at"><span>x=</span><span class="casio-slot" data-slot-path="' + escapeHtml(encodePath(pDX)) + '" data-slot-idx="' + n.xVal.length + '">' + renderAstListHtml(n.xVal, pDX, activePath, activeIdx, showCursor) + '</span></span>' +
        '</span>';
      }
    }
    if (path.length > 0) {
      return '<span class="casio-slot' + (isHere ? ' is-active-slot' : '') + '" data-slot-path="' + escapeHtml(enc) + '" data-slot-idx="' + list.length + '">' + inner + '</span>';
    }
    return inner;
  }

  function getActiveEditorTarget() {
    if (state.promptFlow) {
      return {
        getRoot: function () { return state.promptFlow.editAst; },
        setRoot: function (v) { state.promptFlow.editAst = v; },
        getPath: function () { return state.promptFlow.editPath || []; },
        setPath: function (v) { state.promptFlow.editPath = v; },
        getIdx: function () { return state.promptFlow.editCursor; },
        setIdx: function (v) { state.promptFlow.editCursor = v; },
        allowTemplates: true
      };
    }
    if (state.mode === 'EQN' && state.eqnSubScreen === 'grid') {
      return {
        getRoot: function () { return state.eqnEditAst; },
        setRoot: function (v) { state.eqnEditAst = v; },
        getPath: function () { return state.eqnEditPath || []; },
        setPath: function (v) { state.eqnEditPath = v; },
        getIdx: function () { return state.eqnEditCursor; },
        setIdx: function (v) { state.eqnEditCursor = v; },
        allowTemplates: true
      };
    }
    if (state.mode === 'MATRIX' && state.matSubScreen === 'edit') {
      return {
        getRoot: function () { return state.matEditAst; },
        setRoot: function (v) { state.matEditAst = v; },
        getPath: function () { return state.matEditPath || []; },
        setPath: function (v) { state.matEditPath = v; },
        getIdx: function () { return state.matEditCursor; },
        setIdx: function (v) { state.matEditCursor = v; },
        allowTemplates: true
      };
    }
    if (state.mode === 'MATRIX' && state.matSubScreen === 'calc') {
      return {
        getRoot: function () { return state.matCalcAst; },
        setRoot: function (v) { state.matCalcAst = v; },
        getPath: function () { return []; },
        setPath: function () {},
        getIdx: function () { return state.matCalcCursor; },
        setIdx: function (v) { state.matCalcCursor = v; },
        allowTemplates: false
      };
    }
    if (state.mode === 'VECTOR' && state.vctSubScreen === 'edit') {
      return {
        getRoot: function () { return state.vctEditAst; },
        setRoot: function (v) { state.vctEditAst = v; },
        getPath: function () { return state.vctEditPath || []; },
        setPath: function (v) { state.vctEditPath = v; },
        getIdx: function () { return state.vctEditCursor; },
        setIdx: function (v) { state.vctEditCursor = v; },
        allowTemplates: true
      };
    }
    if (state.mode === 'VECTOR' && state.vctSubScreen === 'calc') {
      return {
        getRoot: function () { return state.vctCalcAst; },
        setRoot: function (v) { state.vctCalcAst = v; },
        getPath: function () { return []; },
        setPath: function () {},
        getIdx: function () { return state.vctCalcCursor; },
        setIdx: function (v) { state.vctCalcCursor = v; },
        allowTemplates: false
      };
    }
    if (state.mode === 'TABLE' && state.tableSubScreen === 'fx') {
      return {
        getRoot: function () { return state.tableFxAst; },
        setRoot: function (v) { state.tableFxAst = v; },
        getPath: function () { return state.tableFxPath; },
        setPath: function (v) { state.tableFxPath = v; },
        getIdx: function () { return state.tableFxCursor; },
        setIdx: function (v) { state.tableFxCursor = v; },
        allowTemplates: true
      };
    }
    if (state.mode === 'TABLE' && (state.tableSubScreen === 'start' || state.tableSubScreen === 'end' || state.tableSubScreen === 'step')) {
      return {
        getRoot: function () { return state.tableEditAst; },
        setRoot: function (v) { state.tableEditAst = v; },
        getPath: function () { return state.tableEditPath || []; },
        setPath: function (v) { state.tableEditPath = v; },
        getIdx: function () { return state.tableEditCursor; },
        setIdx: function (v) { state.tableEditCursor = v; },
        allowTemplates: true
      };
    }
    return {
      getRoot: function () { return state.ast; },
      setRoot: function (v) { state.ast = v; },
      getPath: function () { return state.cursorPath; },
      setPath: function (v) { state.cursorPath = v; },
      getIdx: function () { return state.cursorIdx; },
      setIdx: function (v) { state.cursorIdx = v; },
      allowTemplates: true
    };
  }

  function pullLeftSimpleItems(list, idx) {
    if (idx <= 0) return [];
    var end = idx - 1;
    var prev = list[end];
    if (prev.type !== 'atom') {
      return list.splice(end, 1);
    }
    if (isAtomSimple(prev.tok)) {
      var start = end;
      while (start > 0 && list[start - 1].type === 'atom' && isAtomSimple(list[start - 1].tok)) {
        start -= 1;
      }
      return list.splice(start, idx - start);
    }
    if (prev.tok === ')') {
      var d = 0;
      for (var i = end; i >= 0; i -= 1) {
        if (list[i].type === 'atom') {
          if (list[i].tok === ')') d += 1;
          else if (list[i].tok === '(' || list[i].tok.slice(-1) === '(') {
            d -= 1;
            if (d === 0) return list.splice(i, idx - i);
          }
        }
      }
    }
    return [];
  }

  function insertAtomsIntoTarget(toks, isCont) {
    var isMain = (state.mode === 'COMP' || state.mode === 'CMPLX') && !state.promptFlow;
    if (isMain && state.justEvaluated) {
      if (isCont && state.lastResult && state.lastResult.ok) {
        state.ast = [makeAtom('Ans')];
        state.cursorPath = [];
        state.cursorIdx = 1;
      } else {
        state.ast = [];
        state.cursorPath = [];
        state.cursorIdx = 0;
      }
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
      state.engExpOffset = 0;
    } else if (state.mode === 'MATRIX' && state.matSubScreen === 'calc' && state.matResult) {
      state.matResult = null;
      if (!isCont) {
        state.matCalcAst = [];
        state.matCalcCursor = 0;
      } else {
        state.matCalcAst = state.matResult && state.matResult.matrix ? [makeAtom('MatAns')] : [];
        state.matCalcCursor = state.matCalcAst.length;
      }
    } else if (state.mode === 'VECTOR' && state.vctSubScreen === 'calc' && state.vctResult) {
      state.vctResult = null;
      if (!isCont) {
        state.vctCalcAst = [];
        state.vctCalcCursor = 0;
      } else {
        state.vctCalcAst = state.vctResult && state.vctResult.vector ? [makeAtom('VctAns')] : [];
        state.vctCalcCursor = state.vctCalcAst.length;
      }
    }
    state.statusNote = '';
    var tgt = getActiveEditorTarget();
    var list = getListAtPath(tgt.getRoot(), tgt.getPath());
    var idx = tgt.getIdx();
    for (var i = 0; i < toks.length; i += 1) {
      list.splice(idx, 0, makeAtom(toks[i]));
      idx += 1;
    }
    tgt.setIdx(idx);
    state.historyIdx = -1;
    renderAll();
  }

  function insertTemplateIntoTarget(tplKind) {
    if ((tplKind === 'int' || tplKind === 'deriv') && state.mode !== 'COMP') {
      state.statusNote = COMP_TOOLS_ONLY_MSG;
      renderAll();
      return;
    }
    var isMain = (state.mode === 'COMP' || state.mode === 'CMPLX') && !state.promptFlow;
    if (isMain && state.justEvaluated) {
      if ((tplKind === 'frac' || tplKind === 'pow') && state.lastResult && state.lastResult.ok) {
        state.ast = [makeAtom('Ans')];
        state.cursorPath = [];
        state.cursorIdx = 1;
      } else {
        state.ast = [];
        state.cursorPath = [];
        state.cursorIdx = 0;
      }
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
      state.engExpOffset = 0;
    }
    state.statusNote = '';
    var tgt = getActiveEditorTarget();
    if (!tgt.allowTemplates) return;
    var list = getListAtPath(tgt.getRoot(), tgt.getPath());
    var idx = tgt.getIdx();
    var path = tgt.getPath();

    if (tplKind === 'frac') {
      var pulled = pullLeftSimpleItems(list, idx);
      idx -= pulled.length;
      list.splice(idx, 0, { type: 'frac', num: pulled, den: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: pulled.length > 0 ? 'den' : 'num' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'sqrt' || tplKind === 'cbrt') {
      list.splice(idx, 0, { type: tplKind, rad: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'rad' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'nthroot') {
      list.splice(idx, 0, { type: 'nthroot', deg: [], rad: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'deg' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'pow') {
      var basePulled = pullLeftSimpleItems(list, idx);
      idx -= basePulled.length;
      list.splice(idx, 0, { type: 'pow', base: basePulled, exp: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: basePulled.length > 0 ? 'exp' : 'base' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'pow10' || tplKind === 'powe') {
      var bToks = tplKind === 'pow10' ? [makeAtom('1'), makeAtom('0')] : [makeAtom('e')];
      list.splice(idx, 0, { type: 'pow', base: bToks, exp: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'exp' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'logab') {
      list.splice(idx, 0, { type: 'logab', base: [], arg: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'base' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'int') {
      list.splice(idx, 0, { type: 'int', lower: [], upper: [], expr: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'expr' }]));
      tgt.setIdx(0);
    } else if (tplKind === 'deriv') {
      list.splice(idx, 0, { type: 'deriv', expr: [], xVal: [] });
      tgt.setPath(path.concat([{ idx: idx, slot: 'expr' }]));
      tgt.setIdx(0);
    }
    state.historyIdx = -1;
    renderAll();
  }

  function moveCursorLeftRight(tgt, dir) {
    var root = tgt.getRoot();
    var path = tgt.getPath().slice();
    var idx = tgt.getIdx();
    var list = getListAtPath(root, path);

    if (dir === 'left') {
      if (idx > 0) {
        var leftNode = list[idx - 1];
        if (leftNode.type !== 'atom') {
          var slots = getSlotOrder(leftNode);
          var lastSlot = slots[slots.length - 1];
          tgt.setPath(path.concat([{ idx: idx - 1, slot: lastSlot }]));
          tgt.setIdx(leftNode[lastSlot].length);
          return;
        }
        tgt.setIdx(idx - 1);
        return;
      }
      if (path.length > 0) {
        var lastSeg = path[path.length - 1];
        var parentList = getListAtPath(root, path.slice(0, -1));
        var parentNode = parentList[lastSeg.idx];
        var pSlots = getSlotOrder(parentNode);
        var sPos = pSlots.indexOf(lastSeg.slot);
        if (sPos > 0) {
          var prevSlot = pSlots[sPos - 1];
          path[path.length - 1] = { idx: lastSeg.idx, slot: prevSlot };
          tgt.setPath(path);
          tgt.setIdx(parentNode[prevSlot].length);
        } else {
          tgt.setPath(path.slice(0, -1));
          tgt.setIdx(lastSeg.idx);
        }
      }
    } else {
      if (idx < list.length) {
        var rightNode = list[idx];
        if (rightNode.type !== 'atom') {
          var rSlots = getSlotOrder(rightNode);
          tgt.setPath(path.concat([{ idx: idx, slot: rSlots[0] }]));
          tgt.setIdx(0);
          return;
        }
        tgt.setIdx(idx + 1);
        return;
      }
      if (path.length > 0) {
        var lSeg = path[path.length - 1];
        var pList = getListAtPath(root, path.slice(0, -1));
        var pNode = pList[lSeg.idx];
        var slots2 = getSlotOrder(pNode);
        var pos2 = slots2.indexOf(lSeg.slot);
        if (pos2 < slots2.length - 1) {
          var nextSlot = slots2[pos2 + 1];
          path[path.length - 1] = { idx: lSeg.idx, slot: nextSlot };
          tgt.setPath(path);
          tgt.setIdx(0);
        } else {
          tgt.setPath(path.slice(0, -1));
          tgt.setIdx(lSeg.idx + 1);
        }
      }
    }
  }

  function moveCursorUpDownInTemplate(tgt, dir) {
    var path = tgt.getPath();
    if (path.length === 0) return false;
    var root = tgt.getRoot();
    for (var d = path.length - 1; d >= 0; d -= 1) {
      var seg = path[d];
      var parentList = getListAtPath(root, path.slice(0, d));
      var node = parentList[seg.idx];
      var targetSlot = null;
      if (node.type === 'frac') {
        if (dir === 'down' && seg.slot === 'num') targetSlot = 'den';
        else if (dir === 'up' && seg.slot === 'den') targetSlot = 'num';
      } else if (node.type === 'int') {
        if (dir === 'up' && (seg.slot === 'lower' || seg.slot === 'expr')) targetSlot = 'upper';
        else if (dir === 'down' && (seg.slot === 'upper' || seg.slot === 'expr')) targetSlot = 'lower';
      } else if (node.type === 'pow') {
        if (dir === 'up' && seg.slot === 'base') targetSlot = 'exp';
        else if (dir === 'down' && seg.slot === 'exp') targetSlot = 'base';
      } else if (node.type === 'logab') {
        if (dir === 'up' && seg.slot === 'base') targetSlot = 'arg';
        else if (dir === 'down' && seg.slot === 'arg') targetSlot = 'base';
      } else if (node.type === 'nthroot') {
        if (dir === 'down' && seg.slot === 'deg') targetSlot = 'rad';
        else if (dir === 'up' && seg.slot === 'rad') targetSlot = 'deg';
      } else if (node.type === 'deriv') {
        if (dir === 'down' && seg.slot === 'expr') targetSlot = 'xVal';
        else if (dir === 'up' && seg.slot === 'xVal') targetSlot = 'expr';
      }
      if (targetSlot) {
        var newPath = path.slice(0, d).concat([{ idx: seg.idx, slot: targetSlot }]);
        tgt.setPath(newPath);
        tgt.setIdx(node[targetSlot].length);
        return true;
      }
    }
    return false;
  }

  function deleteInTarget(tgt) {
    var root = tgt.getRoot();
    var path = tgt.getPath().slice();
    var idx = tgt.getIdx();
    var list = getListAtPath(root, path);
    if (idx > 0) {
      list.splice(idx - 1, 1);
      tgt.setIdx(idx - 1);
      return;
    }
    if (path.length > 0) {
      var seg = path[path.length - 1];
      var pPath = path.slice(0, -1);
      var pList = getListAtPath(root, pPath);
      var node = pList[seg.idx];
      var slots = getSlotOrder(node);
      var allEmpty = true;
      for (var i = 0; i < slots.length; i += 1) {
        if (node[slots[i]].length > 0) {
          allEmpty = false;
          break;
        }
      }
      if (allEmpty) {
        pList.splice(seg.idx, 1);
        tgt.setPath(pPath);
        tgt.setIdx(seg.idx);
      } else if (node.type === 'frac' && seg.slot === 'den' && node.den.length === 0) {
        var keep = node.num.slice();
        Array.prototype.splice.apply(pList, [seg.idx, 1].concat(keep));
        tgt.setPath(pPath);
        tgt.setIdx(seg.idx + keep.length);
      } else {
        moveCursorLeftRight(tgt, 'left');
      }
    }
  }

  function parseAstField(astList) {
    var expr;
    try {
      expr = listToExpr(astList, { deg: state.deg, vars: state.vars });
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'Syntax ERROR' };
    }
    if (!expr.trim()) return { ok: true, value: 0, text: '0' };
    var res = evaluateExpression(expr, { deg: state.deg, vars: state.vars, ans: state.ans, preAns: state.preAns });
    if (!res.ok) return { ok: false, error: res.error || 'Syntax ERROR' };
    return { ok: true, value: res.value, text: listToDisplayExpr(astList) };
  }

  // ---------- Evaluation & Mode Runners ----------
  function runMainEvaluation() {
    if (state.ast.length === 0) return;
    var evalVars = Object.assign({}, state.vars, { x: state.vars.X });
    var ctx = { deg: state.deg, vars: evalVars, ans: state.ans, preAns: state.preAns };
    var exprStr;
    try {
      exprStr = listToExpr(state.ast, ctx);
    } catch (err) {
      state.lastResult = { ok: false, error: (err && err.message) || 'Syntax ERROR' };
      state.justEvaluated = true;
      renderAll();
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
      if (state.displayMode !== 'polar' && state.displayMode !== 'dec') {
        state.displayMode = 'exact';
      }
      if (cres.ok) {
        state.complexPreAns = state.complexAns;
        state.complexAns = { re: cres.re, im: cres.im };
        state.history.push({ ast: cloneList(state.ast), result: cres });
        if (state.history.length > 30) state.history.shift();
      }
      renderAll();
      return;
    }

    var res = evaluateExpression(exprStr, ctx);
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
      state.history.push({ ast: cloneList(state.ast), result: res });
      if (state.history.length > 30) state.history.shift();
    }
    renderAll();
  }

  function solveEqnCurrent() {
    var vals = state.eqnInputs[state.eqnType];
    var nums = [];
    for (var i = 0; i < vals.length; i += 1) {
      var r = evaluateExpression(vals[i] || '0', { deg: state.deg, vars: state.vars });
      if (!r.ok) {
        state.eqnResult = { ok: false, error: r.error || 'Syntax ERROR' };
        state.eqnSubScreen = 'result';
        renderAll();
        return;
      }
      nums.push(r.value);
    }
    var out;
    if (state.eqnType === 'linear2') {
      out = solveLinear2x2(nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]);
      out.kind = 'linear2';
    } else if (state.eqnType === 'linear3') {
      out = solveLinear3x3([nums.slice(0, 4), nums.slice(4, 8), nums.slice(8, 12)]);
      out.kind = 'linear3';
    } else if (state.eqnType === 'quad') {
      out = solveQuadraticExact(nums[0], nums[1], nums[2]);
      out.kind = 'quad';
    } else {
      out = solveCubic(nums[0], nums[1], nums[2], nums[3]);
      out.kind = 'cubic';
    }
    state.eqnResult = out;
    state.eqnSubScreen = 'result';
    renderAll();
  }

  function buildNumericMatrix(key) {
    var dim = state.matDims[key];
    var out = [];
    for (var r = 0; r < dim.rows; r += 1) {
      var row = [];
      for (var c = 0; c < dim.cols; c += 1) {
        var res = evaluateExpression(state.matrices[key][r][c] || '0', { deg: state.deg, vars: state.vars });
        if (!res.ok) return null;
        row.push(res.value);
      }
      out.push(row);
    }
    return out;
  }

  function runMatrixCalcExpr() {
    var txt = listToDisplayExpr(state.matCalcAst).trim();
    if (!txt) return;
    var res = evaluateMatrixExpression(txt, function (nm) {
      if (nm === 'MatAns') return state.matAns;
      return buildNumericMatrix(nm.slice(3));
    });
    if (res.ok && res.matrix) state.matAns = res.matrix;
    state.matResult = res;
    renderAll();
  }

  function buildNumericVector(key) {
    var dim = state.vctDims[key];
    var out = [];
    for (var i = 0; i < dim; i += 1) {
      var res = evaluateExpression(state.vectors[key][i] || '0', { deg: state.deg, vars: state.vars });
      if (!res.ok) return null;
      out.push(res.value);
    }
    return out;
  }

  function runVectorCalcExpr() {
    var txt = listToDisplayExpr(state.vctCalcAst).trim();
    if (!txt) return;
    var res = evaluateVectorExpression(txt, function (nm) {
      if (nm === 'VctAns') return state.vctAns;
      return buildNumericVector(nm.slice(3));
    });
    if (res.ok && res.vector) state.vctAns = res.vector;
    state.vctResult = res;
    renderAll();
  }

  function storeValueToVar(varName) {
    state.stoPending = false;
    if (state.mode !== 'COMP') {
      state.statusNote = COMP_MEM_ONLY_MSG;
      renderAll();
      return;
    }
    var val = null;
    if (state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      val = state.lastResult.value;
    } else if (state.ast.length > 0) {
      var exprStr;
      try {
        exprStr = listToExpr(state.ast, { deg: state.deg, vars: state.vars, ans: state.ans, preAns: state.preAns });
      } catch (err) {
        state.lastResult = { ok: false, error: (err && err.message) || 'Syntax ERROR' };
        state.justEvaluated = true;
        renderAll();
        return;
      }
      var evalRes = evaluateExpression(exprStr, {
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
      state.statusNote = COMP_MEM_ONLY_MSG;
      renderAll();
      return;
    }
    var val = null;
    if (state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      val = state.lastResult.value;
    } else if (state.ast.length > 0) {
      var exprStr;
      try {
        exprStr = listToExpr(state.ast, { deg: state.deg, vars: state.vars, ans: state.ans, preAns: state.preAns });
      } catch (err) {
        state.lastResult = { ok: false, error: (err && err.message) || 'Syntax ERROR' };
        state.justEvaluated = true;
        renderAll();
        return;
      }
      var evalRes = evaluateExpression(exprStr, {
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

  // ---------- Cell Selection Helpers ----------
  function loadEqnCell(idx) {
    state.eqnCellIdx = idx;
    var raw = state.eqnInputs[state.eqnType][idx] || '0';
    state.eqnEditAst = raw.split('').map(makeAtom);
    state.eqnEditPath = [];
    state.eqnEditCursor = state.eqnEditAst.length;
  }

  function saveEqnCell() {
    var parsed = parseAstField(state.eqnEditAst);
    if (!parsed.ok) return parsed;
    state.eqnInputs[state.eqnType][state.eqnCellIdx] = formatNumCompact(parsed.value);
    return { ok: true };
  }

  function loadMatCell(r, c) {
    state.matRow = r;
    state.matCol = c;
    var raw = state.matrices[state.matActive][r][c] || '0';
    state.matEditAst = raw.split('').map(makeAtom);
    state.matEditPath = [];
    state.matEditCursor = state.matEditAst.length;
  }

  function saveMatCell() {
    var parsed = parseAstField(state.matEditAst);
    if (!parsed.ok) return parsed;
    state.matrices[state.matActive][state.matRow][state.matCol] = formatNumCompact(parsed.value);
    return { ok: true };
  }

  function loadVctCell(idx) {
    state.vctIdx = idx;
    var raw = state.vectors[state.vctActive][idx] || '0';
    state.vctEditAst = raw.split('').map(makeAtom);
    state.vctEditPath = [];
    state.vctEditCursor = state.vctEditAst.length;
  }

  function saveVctCell() {
    var parsed = parseAstField(state.vctEditAst);
    if (!parsed.ok) return parsed;
    state.vectors[state.vctActive][state.vctIdx] = formatNumCompact(parsed.value);
    return { ok: true };
  }

  // ---------- LCD & Copy Output ----------
  function renderMenuOnLcd(title, items) {
    var h = '<div class="casio-lcd-screen">' +
      '<div class="casio-lcd-title"><span>' + escapeHtml(title) + '</span><span class="casio-lcd-hint-ar">اضغط الرقم أو المس الخيار</span></div>' +
      '<div class="casio-lcd-menu">';
    for (var i = 0; i < items.length; i += 1) {
      h += '<button type="button" class="casio-lcd-menu-item' + (items[i].active ? ' is-selected' : '') + '" data-menu-pick="' + escapeHtml(items[i].id) + '">' + escapeHtml(items[i].label) + '</button>';
    }
    h += '</div></div>';
    return h;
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

  function renderLcd() {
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

    if (state.lcdMenu === 'mode') {
      lcdMainEl.innerHTML = renderMenuOnLcd('MODE', [
        { id: '1', label: '1:COMP', active: state.mode === 'COMP' },
        { id: '2', label: '2:CMPLX', active: state.mode === 'CMPLX' },
        { id: '3', label: '3:EQN', active: state.mode === 'EQN' },
        { id: '4', label: '4:MATRIX', active: state.mode === 'MATRIX' },
        { id: '5', label: '5:VECTOR', active: state.mode === 'VECTOR' },
        { id: '6', label: '6:TABLE', active: state.mode === 'TABLE' }
      ]);
      return;
    }
    if (state.lcdMenu === 'cmplx') {
      lcdMainEl.innerHTML = renderMenuOnLcd('CMPLX (SHIFT+2)', [
        { id: '1', label: '1:arg(' },
        { id: '2', label: '2:Conjg(' },
        { id: '3', label: '3:▸r∠θ' },
        { id: '4', label: '4:▸a+bi' }
      ]);
      return;
    }
    if (state.lcdMenu === 'matrix') {
      lcdMainEl.innerHTML = renderMenuOnLcd('MATRIX (SHIFT+4)', [
        { id: '1', label: '1:Dim' },
        { id: '2', label: '2:Data' },
        { id: '3', label: '3:MatA' },
        { id: '4', label: '4:MatB' },
        { id: '5', label: '5:MatC' },
        { id: '6', label: '6:MatAns' },
        { id: '7', label: '7:det(' },
        { id: '8', label: '8:Trn(' }
      ]);
      return;
    }
    if (state.lcdMenu === 'mat-pick') {
      lcdMainEl.innerHTML = renderMenuOnLcd(state.matPickPurpose === 'dim' ? 'Dim → Select Matrix' : 'Data → Edit Matrix', [
        { id: '1', label: '1:MatA (' + state.matDims.A.rows + '×' + state.matDims.A.cols + ')' },
        { id: '2', label: '2:MatB (' + state.matDims.B.rows + '×' + state.matDims.B.cols + ')' },
        { id: '3', label: '3:MatC (' + state.matDims.C.rows + '×' + state.matDims.C.cols + ')' }
      ]);
      return;
    }
    if (state.lcdMenu === 'mat-dim') {
      lcdMainEl.innerHTML = renderMenuOnLcd('Mat' + state.matActive + ' m×n', MAT_DIM_PRESETS);
      return;
    }
    if (state.lcdMenu === 'vector') {
      lcdMainEl.innerHTML = renderMenuOnLcd('VECTOR (SHIFT+5)', [
        { id: '1', label: '1:Dim' },
        { id: '2', label: '2:Data' },
        { id: '3', label: '3:VctA' },
        { id: '4', label: '4:VctB' },
        { id: '5', label: '5:VctC' },
        { id: '6', label: '6:VctAns' },
        { id: '7', label: '7:Dot' }
      ]);
      return;
    }
    if (state.lcdMenu === 'vct-pick') {
      lcdMainEl.innerHTML = renderMenuOnLcd(state.vctPickPurpose === 'dim' ? 'Dim → Select Vector' : 'Data → Edit Vector', [
        { id: '1', label: '1:VctA (' + state.vctDims.A + 'D)' },
        { id: '2', label: '2:VctB (' + state.vctDims.B + 'D)' },
        { id: '3', label: '3:VctC (' + state.vctDims.C + 'D)' }
      ]);
      return;
    }
    if (state.lcdMenu === 'vct-dim') {
      lcdMainEl.innerHTML = renderMenuOnLcd('Vct' + state.vctActive + ' Dimension', [
        { id: '1', label: '1:3D (x,y,z)' },
        { id: '2', label: '2:2D (x,y)' }
      ]);
      return;
    }
    if (state.rclOpen) {
      var rHtml = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>RCL Variables</span><span class="casio-lcd-hint-ar">اضغط حرف المتغير للاستدعائه</span></div><div class="casio-lcd-menu" style="grid-template-columns:repeat(3,minmax(0,1fr));">';
      for (var vi = 0; vi < VAR_NAMES.length; vi += 1) {
        var vn = VAR_NAMES[vi];
        rHtml += '<button type="button" class="casio-lcd-menu-item" data-rcl-pick="' + vn + '">' + vn + '=' + escapeHtml(formatNumCompact(state.vars[vn])) + '</button>';
      }
      rHtml += '</div></div>';
      lcdMainEl.innerHTML = rHtml;
      return;
    }

    if (state.promptFlow) {
      var pf = state.promptFlow;
      var varLbl = pf.kind === 'solve' ? 'Solve for X (X₀?)' : (pf.vars[pf.step] + '?');
      var curVal = pf.kind === 'solve' ? formatNumCompact(state.vars.X) : formatNumCompact(state.vars[pf.vars[pf.step]]);
      lcdMainEl.innerHTML =
        '<div class="casio-lcd-screen">' +
          '<div class="casio-lcd-title"><span>' + (pf.kind === 'solve' ? 'SOLVE' : 'CALC') + '</span><span class="casio-lcd-hint-ar">اكتب القيمة بالأزرار ثم اضغط =</span></div>' +
          '<div class="casio-expr-area" style="min-height:28px;opacity:0.75;font-size:0.84rem;">' + renderAstListHtml(pf.ast, [], [], 0, false) + '</div>' +
          '<div class="casio-lcd-prompt-row"><span>' + escapeHtml(varLbl) + '</span><span style="opacity:0.65;font-size:0.78rem;">[' + escapeHtml(curVal) + ']</span></div>' +
          '<div class="casio-lcd-editbar"><span>=</span><span class="casio-expr-flow">' + renderAstListHtml(pf.editAst, [], pf.editPath || [], pf.editCursor, true) + '</span></div>' +
        '</div>';
      return;
    }

    if (state.mode === 'COMP' || state.mode === 'CMPLX') {
      var exprHtml = '<div class="casio-expr-area" data-role="expr"><div class="casio-expr-flow">' + renderAstListHtml(state.ast, [], state.cursorPath, state.cursorIdx, !state.justEvaluated) + '</div></div>';
      var resHtml = '<div class="casio-lcd-result-right" data-role="result"></div>';
      if (state.statusNote) {
        resHtml = '<div class="casio-lcd-result-right" data-role="result"><span dir="rtl" class="casio-lcd-hint-ar" style="font-size:0.84rem;opacity:1;">' + escapeHtml(state.statusNote) + '</span></div>';
      } else if (state.lastResult) {
        var lr = state.lastResult;
        if (!lr.ok) {
          resHtml = '<div class="casio-lcd-result-right is-error" data-role="result">' + escapeHtml(lr.error || 'Error') + '</div>';
        } else if (state.mode === 'CMPLX') {
          var cText = state.displayMode === 'polar' ? lr.polarText : (state.displayMode === 'exact' ? (lr.displayExact || lr.displayDec) : lr.displayDec);
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + escapeHtml(cText || '') + '</div>';
        } else if (lr.solveMeta) {
          resHtml = '<div class="calc-991-result-stack" data-role="result" style="border-top:1px dashed rgba(17,29,20,0.16);padding-top:3px;">' +
            '<div class="calc-991-result-line"><span>X =</span><span>' + formatScalarHtml(lr.value, state.displayMode === 'exact') + '</span></div>' +
            '<div class="calc-991-result-line"><span>L−R =</span><span>0</span></div>' +
          '</div>';
        } else if (lr.multi && lr.formatted) {
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + escapeHtml(lr.formatted) + '</div>';
        } else if (state.displayMode === 'dms') {
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + escapeHtml(formatDms(lr.value)) + '</div>';
        } else if (state.displayMode === 'eng') {
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + escapeHtml(formatEngNotation(lr.value, state.engExpOffset) || formatNumCompact(lr.value)) + '</div>';
        } else if (state.displayMode === 'exact' && lr.exact && lr.exact.html) {
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + lr.exact.html + '</div>';
        } else {
          resHtml = '<div class="casio-lcd-result-right" data-role="result">' + escapeHtml(formatNumCompact(lr.value)) + '</div>';
        }
      }
      lcdMainEl.innerHTML = exprHtml + resHtml;
      return;
    }

    if (state.mode === 'EQN') {
      if (state.eqnSubScreen === 'type') {
        lcdMainEl.innerHTML = renderMenuOnLcd('EQN', [
          { id: '1', label: '1:anX+bnY=cn', active: state.eqnType === 'linear2' },
          { id: '2', label: '2:anX+bnY+cnZ=dn', active: state.eqnType === 'linear3' },
          { id: '3', label: '3:aX²+bX+c=0', active: state.eqnType === 'quad' },
          { id: '4', label: '4:aX³+bX²+cX+d=0', active: state.eqnType === 'cubic' }
        ]);
        return;
      }
      if (state.eqnSubScreen === 'grid') {
        var cols = state.eqnType === 'linear2' ? 3 : (state.eqnType === 'linear3' ? 4 : (state.eqnType === 'quad' ? 3 : 4));
        var hdrs = state.eqnType === 'linear2' ? ['a', 'b', 'c'] : (state.eqnType === 'linear3' ? ['a', 'b', 'c', 'd'] : (state.eqnType === 'quad' ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd']));
        var vals = state.eqnInputs[state.eqnType];
        var gHtml = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><button type="button" class="casio-lcd-dim-btn" data-action="eqn-type-pick">EQN: ' + escapeHtml(state.eqnType) + ' ▾</button><span class="casio-lcd-hint-ar">اضغط = للانتقال والحل</span></div><div class="casio-lcd-grid-wrap"><div class="casio-lcd-grid" style="grid-template-columns:repeat(' + cols + ', minmax(0, 1fr));">';
        for (var hi = 0; hi < hdrs.length; hi += 1) {
          gHtml += '<div class="casio-lcd-cell-hdr">' + hdrs[hi] + '</div>';
        }
        for (var gi = 0; gi < vals.length; gi += 1) {
          gHtml += '<button type="button" class="casio-lcd-cell' + (state.eqnCellIdx === gi ? ' is-active' : '') + '" data-eqn-cell="' + gi + '">' + escapeHtml(vals[gi]) + '</button>';
        }
        gHtml += '</div></div><div class="casio-lcd-editbar"><span>Cell ' + (state.eqnCellIdx + 1) + ':</span><span class="casio-expr-flow">' + renderAstListHtml(state.eqnEditAst, state.eqnEditPath || [], state.eqnEditPath || [], state.eqnEditCursor, true) + '</span></div></div>';
        lcdMainEl.innerHTML = gHtml;
        return;
      }
      var er = state.eqnResult;
      var rBody = '';
      if (!er || !er.ok) {
        rBody = '<div class="casio-lcd-result-right is-error" data-role="result">' + escapeHtml((er && er.error) || 'Math ERROR') + '</div>';
      } else if (er.status === 'none' || er.status === 'infinite') {
        rBody = '<div class="casio-lcd-result-right" data-role="result">' + (er.status === 'none' ? 'No Solution' : 'Infinite Solutions') + '</div>';
      } else if (er.kind === 'linear2' || er.kind === 'linear3') {
        rBody = '<div class="calc-991-result-stack" data-role="result">' +
          '<div class="calc-991-result-line"><span>X =</span><span>' + formatScalarHtml(er.x, state.eqnExact) + '</span></div>' +
          '<div class="calc-991-result-line"><span>Y =</span><span>' + formatScalarHtml(er.y, state.eqnExact) + '</span></div>' +
          (er.kind === 'linear3' ? '<div class="calc-991-result-line"><span>Z =</span><span>' + formatScalarHtml(er.z, state.eqnExact) + '</span></div>' : '') +
        '</div>';
      } else if (er.roots) {
        rBody = '<div class="calc-991-result-stack" data-role="result">';
        for (var ri = 0; ri < er.roots.length; ri += 1) {
          var rt = er.roots[ri];
          var vH = state.eqnExact && rt.exactHtml ? rt.exactHtml : escapeHtml(state.eqnExact ? rt.exactText : rt.decText);
          var lbl = er.roots.length === 1 ? 'X =' : 'X' + (ri + 1) + ' =';
          rBody += '<div class="calc-991-result-line"><span>' + lbl + '</span><span>' + vH + '</span></div>';
        }
        if (er.vertex) {
          rBody += '<div class="calc-991-result-line"><span>Vertex =</span><span>(' + formatScalarHtml(er.vertex.x, state.eqnExact) + ', ' + formatScalarHtml(er.vertex.y, state.eqnExact) + ')</span></div>';
        }
        rBody += '</div>';
      }
      lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>EQN Result</span><span class="casio-lcd-hint-ar">AC للتعديل • S⇔D للتبديل</span></div>' + rBody + '</div>';
      return;
    }

    if (state.mode === 'MATRIX') {
      if (state.matSubScreen === 'edit') {
        var dim = state.matDims[state.matActive];
        var mat = state.matrices[state.matActive];
        var mHtml = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><button type="button" class="casio-lcd-dim-btn" data-action="mat-dim-pick" title="تغيير حجم المصفوفة">Mat' + state.matActive + ' (' + dim.rows + '×' + dim.cols + ') ▾</button><span class="casio-lcd-hint-ar">AC للحساب • SHIFT+4 للقائمة</span></div><div class="casio-lcd-grid-wrap"><div class="casio-lcd-grid" style="grid-template-columns:repeat(' + dim.cols + ', minmax(0, 1fr));">';
        for (var mr = 0; mr < dim.rows; mr += 1) {
          for (var mc = 0; mc < dim.cols; mc += 1) {
            var act = mr === state.matRow && mc === state.matCol;
            mHtml += '<button type="button" class="casio-lcd-cell' + (act ? ' is-active' : '') + '" data-mat-cell="' + mr + ',' + mc + '">' + escapeHtml(mat[mr][mc]) + '</button>';
          }
        }
        mHtml += '</div></div><div class="casio-lcd-editbar"><span>[' + (state.matRow + 1) + ',' + (state.matCol + 1) + ']=</span><span class="casio-expr-flow">' + renderAstListHtml(state.matEditAst, state.matEditPath || [], state.matEditPath || [], state.matEditCursor, true) + '</span></div></div>';
        lcdMainEl.innerHTML = mHtml;
        return;
      }
      var mcExpr = '<div class="casio-expr-area" data-role="expr"><div class="casio-expr-flow">' + renderAstListHtml(state.matCalcAst, [], [], state.matCalcCursor, !state.matResult) + '</div></div>';
      var mcRes = '<div class="casio-lcd-result-right" data-role="result"><span class="casio-lcd-hint-ar">اضغط SHIFT+4 لاختيار MatA / det( / Trn(</span></div>';
      if (state.matResult) {
        if (!state.matResult.ok) mcRes = '<div class="casio-lcd-result-right is-error" data-role="result">' + escapeHtml(state.matResult.error) + '</div>';
        else if (typeof state.matResult.scalar === 'number') mcRes = '<div class="casio-lcd-result-right" data-role="result">' + formatScalarHtml(state.matResult.scalar, state.matExact) + '</div>';
        else if (state.matResult.matrix) mcRes = '<div class="casio-lcd-result-right" data-role="result">' + renderMatrixGridHtml(state.matResult.matrix, state.matExact) + '</div>';
      }
      lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>MATRIX Calc</span><span class="casio-lcd-hint-ar">SHIFT+4 للقائمة والتعديل</span></div>' + mcExpr + mcRes + '</div>';
      return;
    }

    if (state.mode === 'VECTOR') {
      if (state.vctSubScreen === 'edit') {
        var vDim = state.vctDims[state.vctActive];
        var vArr = state.vectors[state.vctActive];
        var vLbls = ['x', 'y', 'z'];
        var vHtml = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><button type="button" class="casio-lcd-dim-btn" data-action="vct-dim-pick" title="تغيير بُعد المتجه">Vct' + state.vctActive + ' (' + vDim + 'D) ▾</button><span class="casio-lcd-hint-ar">AC للحساب • SHIFT+5 للقائمة</span></div><div class="casio-lcd-grid" style="grid-template-columns:repeat(' + vDim + ', minmax(0, 1fr));">';
        for (var vi2 = 0; vi2 < vDim; vi2 += 1) vHtml += '<div class="casio-lcd-cell-hdr">' + vLbls[vi2] + '</div>';
        for (var vi3 = 0; vi3 < vDim; vi3 += 1) {
          vHtml += '<button type="button" class="casio-lcd-cell' + (state.vctIdx === vi3 ? ' is-active' : '') + '" data-vct-cell="' + vi3 + '">' + escapeHtml(vArr[vi3]) + '</button>';
        }
        vHtml += '</div><div class="casio-lcd-editbar"><span>' + vLbls[state.vctIdx] + '=</span><span class="casio-expr-flow">' + renderAstListHtml(state.vctEditAst, state.vctEditPath || [], state.vctEditPath || [], state.vctEditCursor, true) + '</span></div></div>';
        lcdMainEl.innerHTML = vHtml;
        return;
      }
      var vcExpr = '<div class="casio-expr-area" data-role="expr"><div class="casio-expr-flow">' + renderAstListHtml(state.vctCalcAst, [], [], state.vctCalcCursor, !state.vctResult) + '</div></div>';
      var vcRes = '<div class="casio-lcd-result-right" data-role="result"><span class="casio-lcd-hint-ar">اضغط SHIFT+5 لاختيار VctA / Dot</span></div>';
      if (state.vctResult) {
        if (!state.vctResult.ok) vcRes = '<div class="casio-lcd-result-right is-error" data-role="result">' + escapeHtml(state.vctResult.error) + '</div>';
        else if (typeof state.vctResult.scalar === 'number') vcRes = '<div class="casio-lcd-result-right" data-role="result">' + formatScalarHtml(state.vctResult.scalar, state.vctExact) + '</div>';
        else if (state.vctResult.vector) {
          vcRes = '<div class="casio-lcd-result-right" data-role="result">[' + state.vctResult.vector.map(function (v) { return formatScalarHtml(v, state.vctExact); }).join(' , ') + ']</div>';
        }
      }
      lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>VECTOR Calc</span><span class="casio-lcd-hint-ar">SHIFT+5 للقائمة والتعديل</span></div>' + vcExpr + vcRes + '</div>';
      return;
    }

    if (state.mode === 'TABLE') {
      if (state.tableSubScreen === 'fx') {
        lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>TABLE f(x)</span><span class="casio-lcd-hint-ar">اكتب الدالة ثم اضغط =</span></div><div class="casio-expr-area" data-role="expr"><span>f(x)=&nbsp;</span><div class="casio-expr-flow">' + renderAstListHtml(state.tableFxAst, [], state.tableFxPath, state.tableFxCursor, true) + '</div></div></div>';
        return;
      }
      if (state.tableSubScreen === 'start' || state.tableSubScreen === 'end' || state.tableSubScreen === 'step') {
        var pTitle = state.tableSubScreen === 'start' ? 'Start?' : (state.tableSubScreen === 'end' ? 'End?' : 'Step?');
        lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>TABLE Setup</span><span class="casio-lcd-hint-ar">اكتب القيمة واضغط =</span></div><div class="casio-lcd-prompt-row"><span>' + pTitle + '</span><span style="opacity:0.65;">[' + escapeHtml(state.tableParams[state.tableSubScreen]) + ']</span></div><div class="casio-lcd-editbar"><span>=</span><span class="casio-expr-flow">' + renderAstListHtml(state.tableEditAst, [], state.tableEditPath || [], state.tableEditCursor, true) + '</span></div></div>';
        return;
      }
      var tr = state.tableResult;
      var tBody = '';
      if (!tr || !tr.ok) {
        tBody = '<div class="casio-lcd-result-right is-error" data-role="result">' + escapeHtml((tr && tr.error) || 'Range ERROR') + '</div>';
      } else {
        tBody = '<div class="calc-991-table-wrap" data-role="result"><table class="calc-991-table"><thead><tr><th>x</th><th>f(x)</th></tr></thead><tbody>';
        for (var ti = 0; ti < tr.rows.length; ti += 1) {
          var row = tr.rows[ti];
          tBody += '<tr><td>' + escapeHtml(formatNumCompact(row.x)) + '</td>';
          if (row.y === null) {
            tBody += '<td class="is-err">' + escapeHtml(row.error || 'Math ERROR') + '</td></tr>';
          } else {
            tBody += '<td>' + escapeHtml(formatNumCompact(row.y)) + '</td></tr>';
          }
        }
        tBody += '</tbody></table></div>';
      }
      lcdMainEl.innerHTML = '<div class="casio-lcd-screen"><div class="casio-lcd-title"><span>TABLE Result</span><span class="casio-lcd-hint-ar">AC لتعديل f(x)</span></div>' + tBody + '</div>';
    }
  }

  function getPlainCopyText() {
    if (state.statusNote && !state.lastResult) return state.statusNote;
    if (state.mode === 'COMP') {
      var r = state.lastResult;
      if (!r) return listToDisplayExpr(state.ast);
      if (!r.ok) return r.error || 'Error';
      if (r.multi && r.formatted) return r.formatted;
      if (state.displayMode === 'dms') return formatDms(r.value);
      if (state.displayMode === 'eng') return formatEngNotation(r.value, state.engExpOffset) || formatNumCompact(r.value);
      if (state.displayMode === 'exact' && r.exact && r.exact.text) return r.exact.text;
      return formatNumCompact(r.value);
    }
    if (state.mode === 'CMPLX') {
      var cr = state.lastResult;
      if (!cr) return listToDisplayExpr(state.ast);
      if (!cr.ok) return cr.error || 'Error';
      if (state.displayMode === 'polar') return cr.polarText || '';
      if (state.displayMode === 'exact') return cr.displayExact || cr.displayDec || '';
      return cr.displayDec || '';
    }
    if (state.mode === 'EQN' && state.eqnResult) {
      var er = state.eqnResult;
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

  function getInsertable() {
    if (state.mode !== 'COMP') return null;
    if (state.lcdMenu || state.promptFlow || state.statusNote || state.stoPending || state.rclOpen) return null;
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
    refreshInsertState();
  }

  // ---------- Mode & Menu Navigation ----------
  function switchMode(newMode) {
    state.mode = newMode;
    state.lcdMenu = null;
    state.promptFlow = null;
    state.rclOpen = false;
    state.stoPending = false;
    state.shift = false;
    state.alpha = false;
    state.statusNote = '';
    if (newMode === 'COMP' || newMode === 'CMPLX') {
      state.ast = [];
      state.cursorPath = [];
      state.cursorIdx = 0;
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
    } else if (newMode === 'EQN') {
      state.eqnSubScreen = 'type';
      state.eqnResult = null;
    } else if (newMode === 'MATRIX') {
      state.matPickPurpose = 'dim';
      state.lcdMenu = 'mat-pick';
      state.matResult = null;
    } else if (newMode === 'VECTOR') {
      state.vctPickPurpose = 'dim';
      state.lcdMenu = 'vct-pick';
      state.vctResult = null;
    } else if (newMode === 'TABLE') {
      state.tableSubScreen = 'fx';
      state.tableFxPath = [];
      state.tableFxCursor = state.tableFxAst.length;
    }
    renderAll();
  }

  function handleLcdMenuPick(pickId) {
    var m = state.lcdMenu;
    state.lcdMenu = null;
    if (m === 'mode') {
      var mMap = { '1': 'COMP', '2': 'CMPLX', '3': 'EQN', '4': 'MATRIX', '5': 'VECTOR', '6': 'TABLE' };
      if (mMap[pickId]) switchMode(mMap[pickId]);
      else renderAll();
      return;
    }
    if (m === 'cmplx') {
      if (pickId === '1') insertAtomsIntoTarget(['arg('], false);
      else if (pickId === '2') insertAtomsIntoTarget(['Conjg('], false);
      else if (pickId === '3') { state.displayMode = 'polar'; renderAll(); }
      else if (pickId === '4') { state.displayMode = 'exact'; renderAll(); }
      return;
    }
    if (m === 'matrix') {
      if (pickId === '1') { state.matPickPurpose = 'dim'; state.lcdMenu = 'mat-pick'; renderAll(); }
      else if (pickId === '2') { state.matPickPurpose = 'edit'; state.lcdMenu = 'mat-pick'; renderAll(); }
      else if (pickId === '3') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['MatA'], false); }
      else if (pickId === '4') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['MatB'], false); }
      else if (pickId === '5') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['MatC'], false); }
      else if (pickId === '6') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['MatAns'], false); }
      else if (pickId === '7') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['det('], false); }
      else if (pickId === '8') { state.matSubScreen = 'calc'; insertAtomsIntoTarget(['Trn('], false); }
      return;
    }
    if (m === 'mat-pick') {
      var mNames = { '1': 'A', '2': 'B', '3': 'C' };
      if (!mNames[pickId]) { renderAll(); return; }
      state.matActive = mNames[pickId];
      if (state.matPickPurpose === 'dim') {
        state.lcdMenu = 'mat-dim';
      } else {
        state.matSubScreen = 'edit';
        loadMatCell(0, 0);
      }
      renderAll();
      return;
    }
    if (m === 'mat-dim') {
      var preset = null;
      for (var i = 0; i < MAT_DIM_PRESETS.length; i += 1) {
        if (MAT_DIM_PRESETS[i].id === pickId) {
          preset = MAT_DIM_PRESETS[i];
          break;
        }
      }
      if (preset) {
        state.matDims[state.matActive] = { rows: preset.rows, cols: preset.cols };
        state.matSubScreen = 'edit';
        loadMatCell(0, 0);
      }
      renderAll();
      return;
    }
    if (m === 'vector') {
      if (pickId === '1') { state.vctPickPurpose = 'dim'; state.lcdMenu = 'vct-pick'; renderAll(); }
      else if (pickId === '2') { state.vctPickPurpose = 'edit'; state.lcdMenu = 'vct-pick'; renderAll(); }
      else if (pickId === '3') { state.vctSubScreen = 'calc'; insertAtomsIntoTarget(['VctA'], false); }
      else if (pickId === '4') { state.vctSubScreen = 'calc'; insertAtomsIntoTarget(['VctB'], false); }
      else if (pickId === '5') { state.vctSubScreen = 'calc'; insertAtomsIntoTarget(['VctC'], false); }
      else if (pickId === '6') { state.vctSubScreen = 'calc'; insertAtomsIntoTarget(['VctAns'], false); }
      else if (pickId === '7') { state.vctSubScreen = 'calc'; insertAtomsIntoTarget(['Dot'], true); }
      return;
    }
    if (m === 'vct-pick') {
      var vNames = { '1': 'A', '2': 'B', '3': 'C' };
      if (!vNames[pickId]) { renderAll(); return; }
      state.vctActive = vNames[pickId];
      if (state.vctPickPurpose === 'dim') {
        state.lcdMenu = 'vct-dim';
      } else {
        state.vctSubScreen = 'edit';
        loadVctCell(0);
      }
      renderAll();
      return;
    }
    if (m === 'vct-dim') {
      if (pickId === '1' || pickId === '2') {
        state.vctDims[state.vctActive] = pickId === '1' ? 3 : 2;
        state.vctSubScreen = 'edit';
        loadVctCell(0);
      }
      renderAll();
    }
  }

  function handleEquals() {
    if (state.promptFlow) {
      var pf = state.promptFlow;
      var valRes = parseAstField(pf.editAst);
      if (!valRes.ok) {
        state.promptFlow = null;
        state.lastResult = { ok: false, error: valRes.error };
        state.justEvaluated = true;
        renderAll();
        return;
      }
      if (pf.kind === 'solve') {
        var eqStr;
        try {
          eqStr = listToExpr(pf.ast, { deg: state.deg, vars: state.vars });
        } catch (e) {
          state.promptFlow = null;
          state.lastResult = { ok: false, error: (e && e.message) || 'Syntax ERROR' };
          state.justEvaluated = true;
          renderAll();
          return;
        }
        var guess = pf.editAst.length > 0 ? valRes.value : state.vars.X;
        var sRes = solveScalarEquation(eqStr, guess, { deg: state.deg, vars: state.vars });
        if (sRes.ok) {
          sRes.solveMeta = true;
          state.vars.X = sRes.value;
          state.preAns = state.ans;
          state.ans = sRes.value;
        }
        state.promptFlow = null;
        state.lastResult = sRes;
        state.justEvaluated = true;
        renderAll();
        return;
      }
      var vName = pf.vars[pf.step];
      var chosen = pf.editAst.length > 0 ? valRes.value : state.vars[vName];
      state.vars[vName] = chosen;
      if (pf.step + 1 < pf.vars.length) {
        pf.step += 1;
        pf.editAst = [];
        pf.editPath = [];
        pf.editCursor = 0;
        renderAll();
        return;
      }
      state.ast = cloneList(pf.ast);
      state.cursorPath = [];
      state.cursorIdx = state.ast.length;
      state.promptFlow = null;
      runMainEvaluation();
      return;
    }

    if (state.mode === 'EQN' && state.eqnSubScreen === 'grid') {
      var sv = saveEqnCell();
      if (!sv.ok) {
        state.eqnResult = { ok: false, error: sv.error };
        state.eqnSubScreen = 'result';
        renderAll();
        return;
      }
      var total = state.eqnInputs[state.eqnType].length;
      if (state.eqnCellIdx + 1 < total) {
        loadEqnCell(state.eqnCellIdx + 1);
        renderAll();
      } else {
        solveEqnCurrent();
      }
      return;
    }
    if (state.mode === 'EQN' && state.eqnSubScreen === 'result') {
      state.eqnSubScreen = 'grid';
      loadEqnCell(0);
      renderAll();
      return;
    }

    if (state.mode === 'MATRIX' && state.matSubScreen === 'edit') {
      var sm = saveMatCell();
      if (!sm.ok) {
        state.matResult = { ok: false, error: sm.error };
        state.matSubScreen = 'calc';
        renderAll();
        return;
      }
      var md = state.matDims[state.matActive];
      if (state.matCol + 1 < md.cols) loadMatCell(state.matRow, state.matCol + 1);
      else if (state.matRow + 1 < md.rows) loadMatCell(state.matRow + 1, 0);
      else loadMatCell(0, 0);
      renderAll();
      return;
    }
    if (state.mode === 'MATRIX' && state.matSubScreen === 'calc') {
      runMatrixCalcExpr();
      return;
    }

    if (state.mode === 'VECTOR' && state.vctSubScreen === 'edit') {
      var sv2 = saveVctCell();
      if (!sv2.ok) {
        state.vctResult = { ok: false, error: sv2.error };
        state.vctSubScreen = 'calc';
        renderAll();
        return;
      }
      var vd = state.vctDims[state.vctActive];
      loadVctCell((state.vctIdx + 1) % vd);
      renderAll();
      return;
    }
    if (state.mode === 'VECTOR' && state.vctSubScreen === 'calc') {
      runVectorCalcExpr();
      return;
    }

    if (state.mode === 'TABLE') {
      if (state.tableSubScreen === 'fx') {
        state.tableSubScreen = 'start';
        state.tableEditAst = [];
        state.tableEditPath = [];
        state.tableEditCursor = 0;
        renderAll();
        return;
      }
      var pKey = state.tableSubScreen;
      if (pKey === 'start' || pKey === 'end' || pKey === 'step') {
        var pv = parseAstField(state.tableEditAst);
        if (!pv.ok) {
          state.tableResult = { ok: false, rows: [], error: pv.error };
          state.tableSubScreen = 'view';
          renderAll();
          return;
        }
        if (state.tableEditAst.length > 0) state.tableParams[pKey] = formatNumCompact(pv.value);
        if (pKey === 'start') {
          state.tableSubScreen = 'end';
          state.tableEditAst = [];
          state.tableEditPath = [];
          state.tableEditCursor = 0;
        } else if (pKey === 'end') {
          state.tableSubScreen = 'step';
          state.tableEditAst = [];
          state.tableEditPath = [];
          state.tableEditCursor = 0;
        } else {
          var sRes2 = evaluateExpression(state.tableParams.start, { deg: state.deg });
          var eRes2 = evaluateExpression(state.tableParams.end, { deg: state.deg });
          var hRes2 = evaluateExpression(state.tableParams.step, { deg: state.deg });
          if (!sRes2.ok || !eRes2.ok || !hRes2.ok) {
            state.tableResult = { ok: false, rows: [], error: 'Syntax ERROR' };
            state.tableSubScreen = 'view';
            renderAll();
            return;
          }
          var fxExpr;
          try {
            fxExpr = listToExpr(state.tableFxAst, { deg: state.deg, vars: state.vars });
          } catch (err) {
            state.tableResult = { ok: false, rows: [], error: (err && err.message) || 'Syntax ERROR' };
            state.tableSubScreen = 'view';
            renderAll();
            return;
          }
          state.tableResult = buildFunctionTable(fxExpr, sRes2.value, eRes2.value, hRes2.value, { deg: state.deg, vars: state.vars });
          state.tableSubScreen = 'view';
        }
        renderAll();
        return;
      }
    }

    runMainEvaluation();
  }

  function handleDmsPress(forceOnly) {
    if (!forceOnly && !state.justEvaluated) {
      var tgt = getActiveEditorTarget();
      var textBefore = listToDisplayExpr(getListAtPath(tgt.getRoot(), tgt.getPath()).slice(0, tgt.getIdx()));
      var lastDeg = textBefore.lastIndexOf('°');
      var lastMin = textBefore.lastIndexOf('′');
      var nextMark = '°';
      if (lastDeg !== -1 && lastDeg > lastMin) nextMark = '′';
      else if (lastMin !== -1 && lastMin > textBefore.lastIndexOf('″')) nextMark = '″';
      insertAtomsIntoTarget([nextMark], false);
      return;
    }
    if (state.mode === 'COMP' && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
      state.displayMode = forceOnly ? 'dms' : (state.displayMode === 'dms' ? 'exact' : 'dms');
      renderAll();
    }
  }

  function handleSdToggle() {
    if (state.mode === 'COMP' || state.mode === 'CMPLX') {
      if (state.lastResult && state.lastResult.ok) {
        state.displayMode = state.displayMode === 'dec' ? 'exact' : 'dec';
        renderAll();
      }
      return;
    }
    if (state.mode === 'EQN') { state.eqnExact = !state.eqnExact; renderAll(); return; }
    if (state.mode === 'MATRIX') { state.matExact = !state.matExact; renderAll(); return; }
    if (state.mode === 'VECTOR') { state.vctExact = !state.vctExact; renderAll(); }
  }

  function handleKeyId(keyId) {
    if (keyId === 'shift') { state.shift = !state.shift; state.alpha = false; renderAll(); return; }
    if (keyId === 'alpha') { state.alpha = !state.alpha; state.shift = false; renderAll(); return; }
    if (keyId === 'mode') {
      state.shift = false;
      state.alpha = false;
      state.stoPending = false;
      state.rclOpen = false;
      state.lcdMenu = state.lcdMenu === 'mode' ? null : 'mode';
      renderAll();
      return;
    }
    if (keyId === 'dr') {
      state.shift = false;
      state.alpha = false;
      state.deg = !state.deg;
      renderAll();
      return;
    }

    if (keyId === 'up' || keyId === 'down' || keyId === 'left' || keyId === 'right') {
      if (state.mode === 'TABLE' && state.tableSubScreen === 'view') {
        var tw = lcdMainEl.querySelector('.calc-991-table-wrap');
        if (tw) tw.scrollTop += keyId === 'down' ? 40 : -40;
        return;
      }
      if (state.mode === 'EQN' && state.eqnSubScreen === 'grid') {
        var cols = state.eqnType === 'linear2' ? 3 : (state.eqnType === 'linear3' ? 4 : (state.eqnType === 'quad' ? 3 : 4));
        var tot = state.eqnInputs[state.eqnType].length;
        if (keyId === 'left' || keyId === 'right') {
          var tgtE = getActiveEditorTarget();
          var curIdx = tgtE.getIdx();
          var curLen = getListAtPath(tgtE.getRoot(), tgtE.getPath()).length;
          if ((keyId === 'left' && curIdx > 0) || (keyId === 'right' && curIdx < curLen)) {
            moveCursorLeftRight(tgtE, keyId);
          } else {
            saveEqnCell();
            loadEqnCell((state.eqnCellIdx + (keyId === 'right' ? 1 : tot - 1)) % tot);
          }
        } else {
          saveEqnCell();
          loadEqnCell((state.eqnCellIdx + (keyId === 'down' ? cols : tot - cols)) % tot);
        }
        renderAll();
        return;
      }
      if (state.mode === 'MATRIX' && state.matSubScreen === 'edit') {
        var md = state.matDims[state.matActive];
        saveMatCell();
        var nr = state.matRow;
        var nc = state.matCol;
        if (keyId === 'right') nc = (nc + 1) % md.cols;
        else if (keyId === 'left') nc = (nc + md.cols - 1) % md.cols;
        else if (keyId === 'down') nr = (nr + 1) % md.rows;
        else if (keyId === 'up') nr = (nr + md.rows - 1) % md.rows;
        loadMatCell(nr, nc);
        renderAll();
        return;
      }
      if (state.mode === 'VECTOR' && state.vctSubScreen === 'edit') {
        var vd = state.vctDims[state.vctActive];
        saveVctCell();
        if (keyId === 'right' || keyId === 'down') loadVctCell((state.vctIdx + 1) % vd);
        else loadVctCell((state.vctIdx + vd - 1) % vd);
        renderAll();
        return;
      }

      var tgt = getActiveEditorTarget();
      if (state.justEvaluated && (state.mode === 'COMP' || state.mode === 'CMPLX') && !state.promptFlow) {
        if (keyId === 'left' || keyId === 'right') {
          state.justEvaluated = false;
          state.cursorPath = [];
          state.cursorIdx = keyId === 'left' ? state.ast.length : 0;
          renderAll();
          return;
        }
      }
      if (keyId === 'left' || keyId === 'right') {
        moveCursorLeftRight(tgt, keyId);
        renderAll();
        return;
      }
      if (!moveCursorUpDownInTemplate(tgt, keyId)) {
        if ((state.mode === 'COMP' || state.mode === 'CMPLX') && state.history.length > 0 && !state.promptFlow) {
          if (keyId === 'up') {
            if (state.historyIdx === -1) state.historyIdx = state.history.length - 1;
            else if (state.historyIdx > 0) state.historyIdx -= 1;
          } else {
            if (state.historyIdx === -1) return;
            if (state.historyIdx < state.history.length - 1) {
              state.historyIdx += 1;
            } else {
              state.historyIdx = -1;
              state.ast = [];
              state.cursorPath = [];
              state.cursorIdx = 0;
              state.lastResult = null;
              state.justEvaluated = false;
              renderAll();
              return;
            }
          }
          var hItem = state.history[state.historyIdx];
          state.ast = cloneList(hItem.ast);
          state.cursorPath = [];
          state.cursorIdx = state.ast.length;
          state.lastResult = hItem.result;
          state.justEvaluated = true;
          state.statusNote = '';
        }
      }
      renderAll();
      return;
    }

    if (state.lcdMenu && /^[1-9]$/.test(keyId)) {
      state.shift = false;
      state.alpha = false;
      handleLcdMenuPick(keyId);
      return;
    }
    if (state.mode === 'EQN' && state.eqnSubScreen === 'type' && /^[1-4]$/.test(keyId)) {
      state.shift = false;
      state.alpha = false;
      var eMap = { '1': 'linear2', '2': 'linear3', '3': 'quad', '4': 'cubic' };
      state.eqnType = eMap[keyId];
      state.eqnSubScreen = 'grid';
      loadEqnCell(0);
      renderAll();
      return;
    }

    var keyDef = null;
    for (var i = 0; i < SCI_KEYS.length; i += 1) {
      if (SCI_KEYS[i].id === keyId) { keyDef = SCI_KEYS[i]; break; }
    }
    if (!keyDef) {
      for (var j = 0; j < NUM_KEYS.length; j += 1) {
        if (NUM_KEYS[j].id === keyId) { keyDef = NUM_KEYS[j]; break; }
      }
    }
    if (!keyDef) return;

    var wasShift = state.shift;
    var wasAlpha = state.alpha;
    state.shift = false;
    state.alpha = false;

    if (state.stoPending && keyDef.varName) {
      storeValueToVar(keyDef.varName);
      return;
    }
    if (state.rclOpen && keyDef.varName) {
      state.rclOpen = false;
      insertAtomsIntoTarget([keyDef.varName], false);
      return;
    }

    var spec = wasShift && keyDef.shift ? keyDef.shift : (wasAlpha && keyDef.alpha ? keyDef.alpha : keyDef.primary);
    if (!spec) { renderAll(); return; }

    if (spec.tpl) { insertTemplateIntoTarget(spec.tpl); return; }
    if (spec.token) {
      var contOps = ['+', '-', '*', '÷', '^2', '^3', '^-1', '!', '%', 'nPr', 'nCr'];
      insertAtomsIntoTarget([spec.token], contOps.indexOf(spec.token) !== -1);
      return;
    }
    if (spec.tokens) {
      insertAtomsIntoTarget(spec.tokens, spec.tokens[0] === '*');
      return;
    }
    if (spec.trig) {
      var fn = spec.trig;
      if (state.hypMode === 'inv') {
        fn = (fn === 'sin' || fn === 'cos' || fn === 'tan') ? ('a' + fn + 'h') : (fn + 'h');
        state.hypMode = null;
      } else if (state.hypMode === 'hyp') {
        fn = fn + 'h';
        state.hypMode = null;
      }
      insertAtomsIntoTarget([fn + '('], false);
      return;
    }

    var act = spec.action;
    if (act === 'equals') {
      handleEquals();
    } else if (act === 'del') {
      state.statusNote = '';
      if (state.justEvaluated && (state.mode === 'COMP' || state.mode === 'CMPLX') && !state.promptFlow) {
        state.justEvaluated = false;
        state.lastResult = null;
        renderAll();
        return;
      }
      deleteInTarget(getActiveEditorTarget());
      renderAll();
    } else if (act === 'ac') {
      state.lcdMenu = null;
      state.rclOpen = false;
      state.stoPending = false;
      state.statusNote = '';
      if (state.promptFlow) { state.promptFlow = null; renderAll(); return; }
      if (state.mode === 'EQN') {
        if (state.eqnSubScreen === 'result') { state.eqnSubScreen = 'grid'; loadEqnCell(0); }
        else { state.eqnSubScreen = 'type'; }
        renderAll();
        return;
      }
      if (state.mode === 'MATRIX') { state.matSubScreen = 'calc'; state.matCalcAst = []; state.matCalcCursor = 0; state.matResult = null; renderAll(); return; }
      if (state.mode === 'VECTOR') { state.vctSubScreen = 'calc'; state.vctCalcAst = []; state.vctCalcCursor = 0; state.vctResult = null; renderAll(); return; }
      if (state.mode === 'TABLE') { state.tableSubScreen = 'fx'; state.tableFxPath = []; state.tableFxCursor = state.tableFxAst.length; renderAll(); return; }
      state.ast = [];
      state.cursorPath = [];
      state.cursorIdx = 0;
      state.justEvaluated = false;
      state.lastResult = null;
      state.displayMode = 'exact';
      state.engExpOffset = 0;
      renderAll();
    } else if (act === 'off') {
      reset();
      if (typeof options.onClose === 'function') options.onClose();
    } else if (act === 'toggle-sd') {
      handleSdToggle();
    } else if (act === 'toggle-hyp') {
      state.hypMode = state.hypMode === 'hyp' ? null : 'hyp';
      renderAll();
    } else if (act === 'toggle-hyp-inv') {
      state.hypMode = state.hypMode === 'inv' ? null : 'inv';
      renderAll();
    } else if (act === 'toggle-sto') {
      if (state.mode !== 'COMP') {
        state.statusNote = COMP_MEM_ONLY_MSG;
        state.stoPending = false;
        renderAll();
        return;
      }
      state.stoPending = !state.stoPending;
      state.rclOpen = false;
      state.lcdMenu = null;
      renderAll();
    } else if (act === 'toggle-rcl') {
      state.rclOpen = !state.rclOpen;
      state.stoPending = false;
      state.lcdMenu = null;
      renderAll();
    } else if (act === 'menu-cmplx') {
      if (state.mode !== 'CMPLX') switchMode('CMPLX');
      else { state.lcdMenu = 'cmplx'; renderAll(); }
    } else if (act === 'menu-matrix') {
      if (state.mode !== 'MATRIX') switchMode('MATRIX');
      else { state.lcdMenu = 'matrix'; renderAll(); }
    } else if (act === 'menu-vector') {
      if (state.mode !== 'VECTOR') switchMode('VECTOR');
      else { state.lcdMenu = 'vector'; renderAll(); }
    } else if (act === 'eng-or-i') {
      if (state.mode === 'CMPLX') {
        insertAtomsIntoTarget(['i'], false);
      } else if (state.mode === 'COMP' && state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
        if (state.displayMode !== 'eng') { state.displayMode = 'eng'; state.engExpOffset = 0; }
        else if (state.engExpOffset > -15) { state.engExpOffset -= 3; }
        renderAll();
      } else {
        insertAtomsIntoTarget(['*', '1', '0', '^'], state.justEvaluated);
      }
    } else if (act === 'eng-back') {
      if (state.mode === 'COMP' && state.justEvaluated && state.lastResult && state.lastResult.ok && typeof state.lastResult.value === 'number') {
        if (state.displayMode !== 'eng') { state.displayMode = 'eng'; state.engExpOffset = 3; }
        else if (state.engExpOffset < 15) { state.engExpOffset += 3; }
        renderAll();
      }
    } else if (act === 'dms') {
      handleDmsPress(false);
    } else if (act === 'dms-force') {
      handleDmsPress(true);
    } else if (act === 'calc-prompt') {
      if (state.mode !== 'COMP') { state.statusNote = COMP_TOOLS_ONLY_MSG; renderAll(); return; }
      var astCopy = state.ast.length > 0 ? cloneList(state.ast) : [makeAtom('X')];
      state.promptFlow = { kind: 'calc', ast: astCopy, vars: extractVarsFromList(astCopy), step: 0, editAst: [], editPath: [], editCursor: 0 };
      renderAll();
    } else if (act === 'solve-prompt') {
      if (state.mode !== 'COMP') { state.statusNote = COMP_TOOLS_ONLY_MSG; renderAll(); return; }
      var eqCopy = state.ast.length > 0 ? cloneList(state.ast) : [makeAtom('2'), makeAtom('X'), makeAtom('-'), makeAtom('6'), makeAtom('='), makeAtom('0')];
      state.promptFlow = { kind: 'solve', ast: eqCopy, editAst: [], editPath: [], editCursor: 0 };
      renderAll();
    } else if (act === 'm-plus') {
      adjustMemory(1);
    } else if (act === 'm-minus') {
      adjustMemory(-1);
    }
  }

  function onRootClick(e) {
    var menuBtn = e.target.closest('[data-menu-pick]');
    if (menuBtn) { handleLcdMenuPick(menuBtn.getAttribute('data-menu-pick')); return; }

    var rclBtn = e.target.closest('[data-rcl-pick]');
    if (rclBtn) {
      state.rclOpen = false;
      insertAtomsIntoTarget([rclBtn.getAttribute('data-rcl-pick')], false);
      return;
    }

    var eqnCell = e.target.closest('[data-eqn-cell]');
    if (eqnCell) {
      saveEqnCell();
      loadEqnCell(Number(eqnCell.getAttribute('data-eqn-cell')));
      renderAll();
      return;
    }

    var matCell = e.target.closest('[data-mat-cell]');
    if (matCell) {
      saveMatCell();
      var pts = matCell.getAttribute('data-mat-cell').split(',');
      loadMatCell(Number(pts[0]), Number(pts[1]));
      renderAll();
      return;
    }

    var vctCell = e.target.closest('[data-vct-cell]');
    if (vctCell) {
      saveVctCell();
      loadVctCell(Number(vctCell.getAttribute('data-vct-cell')));
      renderAll();
      return;
    }

    var slotEl = e.target.closest('[data-slot-path]');
    if (slotEl) {
      e.stopPropagation();
      var tgt = getActiveEditorTarget();
      state.justEvaluated = false;
      tgt.setPath(decodePath(slotEl.getAttribute('data-slot-path')));
      tgt.setIdx(Number(slotEl.getAttribute('data-slot-idx') || '0'));
      renderAll();
      return;
    }

    var keyBtn = e.target.closest('[data-key]');
    if (keyBtn) {
      handleKeyId(keyBtn.getAttribute('data-key'));
      return;
    }

    var actBtn = e.target.closest('[data-action]');
    if (!actBtn) return;
    var act = actBtn.getAttribute('data-action');
    if (act === 'close') {
      if (typeof options.onClose === 'function') options.onClose();
    } else if (act === 'toggle-angle') {
      state.deg = !state.deg;
      renderAll();
    } else if (act === 'mat-dim-pick') {
      saveMatCell();
      state.lcdMenu = 'mat-dim';
      renderAll();
    } else if (act === 'vct-dim-pick') {
      saveVctCell();
      state.lcdMenu = 'vct-dim';
      renderAll();
    } else if (act === 'eqn-type-pick') {
      saveEqnCell();
      state.eqnSubScreen = 'type';
      renderAll();
    } else if (act === 'copy') {
      var txt = getPlainCopyText();
      if (!txt) return;
      copyTextSafe(txt).then(function (ok) {
        if (destroyed || !copyBtn) return;
        copyBtn.textContent = ok ? '✓ تم النسخ' : 'تعذر النسخ';
        copyBtn.classList.toggle('is-copied', Boolean(ok));
        clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = setTimeout(function () {
          if (!destroyed && copyBtn) {
            copyBtn.textContent = '📋 نسخ الناتج';
            copyBtn.classList.remove('is-copied');
          }
        }, 1400);
      });
    } else if (act === 'insert') {
      var insVal = getInsertable();
      if (insVal !== null && typeof options.onInsertScalar === 'function') {
        options.onInsertScalar(insVal);
        if (insertBtn) {
          insertBtn.textContent = '✓ تم الإدخال';
          clearTimeout(insertFeedbackTimer);
          insertFeedbackTimer = setTimeout(function () {
            if (!destroyed && insertBtn) insertBtn.textContent = '📥 إدخال في خانة الحل';
          }, 1200);
        }
      }
    }
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (tag === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;

    var k = e.key;
    if (/^[0-9]$/.test(k)) { e.preventDefault(); handleKeyId(k); return; }
    if (k === '.') { e.preventDefault(); handleKeyId('dot'); return; }
    if (k === '+') { e.preventDefault(); handleKeyId('add'); return; }
    if (k === '-') { e.preventDefault(); handleKeyId('sub'); return; }
    if (k === '*') { e.preventDefault(); handleKeyId('mul'); return; }
    if (k === '/') { e.preventDefault(); insertTemplateIntoTarget('frac'); return; }
    if (k === '^') { e.preventDefault(); insertTemplateIntoTarget('pow'); return; }
    if (k === '(') { e.preventDefault(); handleKeyId('lparen'); return; }
    if (k === ')') { e.preventDefault(); handleKeyId('rparen'); return; }
    if (k === 'x' || k === 'X') { e.preventDefault(); insertAtomsIntoTarget(['X'], false); return; }
    if (k === 'ArrowLeft') { e.preventDefault(); handleKeyId('left'); return; }
    if (k === 'ArrowRight') { e.preventDefault(); handleKeyId('right'); return; }
    if (k === 'ArrowUp') { e.preventDefault(); handleKeyId('up'); return; }
    if (k === 'ArrowDown') { e.preventDefault(); handleKeyId('down'); return; }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); handleKeyId('del'); return; }
    if (k === 'Escape') { e.preventDefault(); handleKeyId('ac'); return; }
    if (k === 'Enter' || k === '=') { e.preventDefault(); handleKeyId('eq'); return; }
  }

  function focus() {
    try {
      rootEl.focus({ preventScroll: true });
    } catch (err) {
      rootEl.focus();
    }
  }

  function reset() {
    state = buildDefaultState();
    renderKeypad();
    renderAll();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(insertFeedbackTimer);
    clearTimeout(copyFeedbackTimer);
    rootEl.removeEventListener('click', onRootClick);
    rootEl.removeEventListener('keydown', onKeyDown);
    if (containerEl) containerEl.innerHTML = '';
  }

  rootEl.addEventListener('click', onRootClick);
  rootEl.addEventListener('keydown', onKeyDown);
  renderKeypad();
  renderAll();

  return {
    getInsertable: getInsertable,
    refreshInsertState: refreshInsertState,
    focus: focus,
    reset: reset,
    destroy: destroy
  };
}
