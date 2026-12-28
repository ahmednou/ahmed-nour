// Pure ES2019 Casio fx-991ES PLUS COMP math engine, exact formatter, and calculus/solver.
// Zero external dependencies; never uses dynamic code execution.

var ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

var KEYWORDS = [
  'nthRoot',
  'PreAns',
  'arcsin',
  'arccos',
  'arctan',
  'asinh',
  'acosh',
  'atanh',
  'log10',
  'sinh',
  'cosh',
  'tanh',
  'asin',
  'acos',
  'atan',
  'sqrt',
  'cbrt',
  'Ans',
  'Pol',
  'Rec',
  'abs',
  'dms',
  'exp',
  'log',
  'sin',
  'cos',
  'tan',
  'nPr',
  'nCr',
  'ln',
  'pi',
  'PI'
];

var FUNC_SET = {
  sin: true,
  cos: true,
  tan: true,
  asin: true,
  acos: true,
  atan: true,
  arcsin: true,
  arccos: true,
  arctan: true,
  sinh: true,
  cosh: true,
  tanh: true,
  asinh: true,
  acosh: true,
  atanh: true,
  log: true,
  log10: true,
  ln: true,
  exp: true,
  abs: true,
  sqrt: true,
  cbrt: true,
  nthRoot: true,
  dms: true,
  Pol: true,
  Rec: true
};

function CalcError(type) {
  this.name = 'CalcError';
  this.errorType = type;
  this.message = type;
}

function makeErrorResult(errorType) {
  return {
    ok: false,
    value: NaN,
    exact: null,
    insertable: null,
    error: errorType || 'Syntax ERROR'
  };
}

function toAsciiDigits(input) {
  var s = String(input != null ? input : '');
  var out = '';
  for (var i = 0; i < s.length; i += 1) {
    var ch = s[i];
    var idx = ARABIC_DIGITS.indexOf(ch);
    out += idx !== -1 ? String(idx) : ch;
  }
  return out;
}

function normalizeExprString(raw) {
  var s = toAsciiDigits(raw);
  s = s
    .replace(/٫/g, '.')
    .replace(/،/g, ',')
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/ˣ√/g, 'ⁿ√');
  return s;
}

function formatDecimalScalar(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) < 1e-12) return '0';
  var rounded = Number(val.toPrecision(10));
  var str = String(rounded);
  if (str.indexOf('e') === -1 && str.indexOf('E') === -1) return str;
  if (Math.abs(rounded) >= 1e-12 && Math.abs(rounded) < 1e15) {
    return rounded.toFixed(12).replace(/\.?0+$/, '');
  }
  if (Math.abs(rounded) >= 1e15 && Math.abs(rounded) < 1e20) {
    return rounded.toFixed(0);
  }
  return str;
}

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    var t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

function approxRational(x, maxDen, tol) {
  if (!(x >= 0) || !Number.isFinite(x)) return null;
  var h1 = 1;
  var h2 = 0;
  var k1 = 0;
  var k2 = 1;
  var b = x;
  for (var step = 0; step < 36; step += 1) {
    var a = Math.floor(b);
    var h = a * h1 + h2;
    var k = a * k1 + k2;
    if (k > maxDen) break;
    if (Math.abs(x - h / k) <= tol) {
      var g = gcd(h, k);
      return { num: h / g, den: k / g };
    }
    h2 = h1;
    h1 = h;
    k2 = k1;
    k1 = k;
    var frac = b - a;
    if (frac < 1e-14) break;
    b = 1 / frac;
  }
  if (k1 > 0 && k1 <= maxDen && Math.abs(x - h1 / k1) <= tol) {
    var gFinal = gcd(h1, k1);
    return { num: h1 / gFinal, den: k1 / gFinal };
  }
  return null;
}

function factorSquarePart(n) {
  var sq = 1;
  var sf = n;
  var d = 2;
  while (d * d <= sf) {
    while (sf % (d * d) === 0) {
      sq *= d;
      sf = sf / (d * d);
    }
    d += d === 2 ? 1 : 2;
  }
  return { sq: sq, sf: sf };
}

function buildFractionHtml(numHtml, denHtml) {
  return '<span class="calc-frac"><span class="calc-num">' + numHtml + '</span><span class="calc-den">' + denHtml + '</span></span>';
}

function buildSqrtHtml(radicand) {
  return '<span class="calc-sqrt"><span class="calc-sqrt-sym">√</span><span class="calc-radicand">' + String(radicand) + '</span></span>';
}

export function formatExactRationalOrSurd(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) < 1e-12) {
    return { text: '0', html: '0', insertable: '0', mixedText: '0' };
  }

  var sign = val < 0 ? '-' : '';
  var absVal = Math.abs(val);

  var roundedInt = Math.round(absVal);
  if (roundedInt > 0 && Math.abs(absVal - roundedInt) < 1e-10 && absVal <= 1e12) {
    var intStr = sign + String(roundedInt);
    return { text: intStr, html: intStr, insertable: intStr, mixedText: intStr };
  }

  // 1. Reduced rational a/b
  var rat = approxRational(absVal, 10000, 1e-9);
  if (rat && rat.num > 0 && rat.num <= 1e7 && Math.abs(absVal - rat.num / rat.den) <= 1e-9) {
    if (rat.den === 1) {
      var wholeStr = sign + String(rat.num);
      return { text: wholeStr, html: wholeStr, insertable: wholeStr, mixedText: wholeStr };
    }
    var fracText = sign + rat.num + '/' + rat.den;
    var fracHtml = sign + buildFractionHtml(String(rat.num), String(rat.den));
    var mixed = fracText;
    if (rat.num > rat.den) {
      var q = Math.floor(rat.num / rat.den);
      var r = rat.num % rat.den;
      mixed = sign + q + ' ' + r + '/' + rat.den;
    }
    return { text: fracText, html: fracHtml, insertable: fracText, mixedText: mixed };
  }

  // 2. Exact pi multiples a*pi/b
  var piRat = approxRational(absVal / Math.PI, 1000, 1e-9);
  if (piRat && piRat.num > 0 && piRat.num <= 1e6 && Math.abs(absVal - (piRat.num / piRat.den) * Math.PI) <= 1e-9 * Math.max(1, absVal)) {
    var piCoef = piRat.num === 1 ? '' : String(piRat.num);
    var piNum = piCoef + 'π';
    var piText = piRat.den === 1 ? sign + piNum : sign + piNum + '/' + piRat.den;
    var piHtml = piRat.den === 1 ? sign + piNum : sign + buildFractionHtml(piNum, String(piRat.den));
    return { text: piText, html: piHtml, insertable: piText, mixedText: null };
  }

  // 3. Single square-root surds a*sqrt(b)/c with squarefree b <= 500
  var sqVal = absVal * absVal;
  if (sqVal > 0 && sqVal < 1e9) {
    var sqRat = approxRational(sqVal, 10000, 1e-8 * Math.max(1, sqVal));
    if (sqRat && sqRat.num > 0 && sqRat.num <= 1e8) {
      var pFac = factorSquarePart(sqRat.num);
      var qFac = factorSquarePart(sqRat.den);
      var a = pFac.sq;
      var b = pFac.sf * qFac.sf;
      var c = qFac.sq * qFac.sf;
      var g = gcd(a, c);
      a = a / g;
      c = c / g;
      if (b >= 2 && b <= 500 && c <= 500 && a <= 10000) {
        var recon = (a * Math.sqrt(b)) / c;
        if (Math.abs(absVal - recon) <= 1e-9) {
          var aPrefix = a === 1 ? '' : String(a);
          var surdTopText = aPrefix + '√' + b;
          var surdTopHtml = aPrefix + buildSqrtHtml(b);
          var surdText = c === 1 ? sign + surdTopText : sign + surdTopText + '/' + c;
          var surdHtml = c === 1 ? sign + surdTopHtml : sign + buildFractionHtml(surdTopHtml, String(c));
          return { text: surdText, html: surdHtml, insertable: surdText, mixedText: null };
        }
      }
    }
  }

  return null;
}

export function formatDms(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '';
  var sign = val < 0 ? '-' : '';
  var totalArcSec = Math.abs(val) * 3600;
  var roundedHundredths = Math.round(totalArcSec * 100) / 100;
  var deg = Math.floor(roundedHundredths / 3600);
  var rem = roundedHundredths - deg * 3600;
  var min = Math.floor(rem / 60);
  var sec = Math.round((rem - min * 60) * 100) / 100;
  if (sec >= 60) {
    sec -= 60;
    min += 1;
  }
  if (min >= 60) {
    min -= 60;
    deg += 1;
  }
  var secStr = Math.abs(sec - Math.round(sec)) < 1e-6 ? String(Math.round(sec)) : String(sec);
  return sign + deg + '° ' + min + '′ ' + secStr + '″';
}

function isDigitChar(ch) {
  return ch >= '0' && ch <= '9';
}

function isAlphaChar(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isAlphaNumChar(ch) {
  return isAlphaChar(ch) || isDigitChar(ch) || ch === '_';
}

var COMPLEX_KEYWORDS = ['Conjg', 'conjg', 'arg'];

function matchKeywordFromList(list, str, pos) {
  for (var i = 0; i < list.length; i += 1) {
    var kw = list[i];
    if (str.slice(pos, pos + kw.length) === kw) {
      return kw;
    }
  }
  return null;
}

function matchKeywordAt(str, pos) {
  return matchKeywordFromList(KEYWORDS, str, pos);
}

export function tokenize(rawExpr, tokenOpts) {
  var isComplex = Boolean(tokenOpts && tokenOpts.complex);
  var s = normalizeExprString(rawExpr);
  var tokens = [];
  var i = 0;

  while (i < s.length) {
    var ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i += 1;
      continue;
    }

    // Number literal (with optional decimal and optional scientific exponent when followed by sign/digit)
    if (isDigitChar(ch) || (ch === '.' && isDigitChar(s[i + 1] || ''))) {
      var start = i;
      var hasDot = false;
      while (i < s.length && (isDigitChar(s[i]) || (!hasDot && s[i] === '.'))) {
        if (s[i] === '.') hasDot = true;
        i += 1;
      }
      if (i < s.length && (s[i] === 'e' || s[i] === 'E')) {
        var next1 = s[i + 1] || '';
        var next2 = s[i + 2] || '';
        if (isDigitChar(next1) || ((next1 === '+' || next1 === '-') && isDigitChar(next2))) {
          i += 1;
          if (s[i] === '+' || s[i] === '-') i += 1;
          while (i < s.length && isDigitChar(s[i])) i += 1;
        }
      }
      var numVal = Number(s.slice(start, i));
      if (!Number.isFinite(numVal)) throw new CalcError('Math ERROR');
      tokens.push({ type: 'NUMBER', value: numVal });
      continue;
    }

    if (ch === 'π') {
      tokens.push({ type: 'CONST', value: 'pi' });
      i += 1;
      continue;
    }

    if (ch === '√') {
      tokens.push({ type: 'FUNC', value: 'sqrt' });
      i += 1;
      continue;
    }

    if (ch === '∛') {
      tokens.push({ type: 'FUNC', value: 'cbrt' });
      i += 1;
      continue;
    }

    if (ch === 'ⁿ' && s[i + 1] === '√') {
      tokens.push({ type: 'NTH_ROOT', value: 'ⁿ√' });
      i += 2;
      continue;
    }

    if (ch === '²') {
      tokens.push({ type: 'POSTFIX', value: '^2' });
      i += 1;
      continue;
    }

    if (ch === '³') {
      tokens.push({ type: 'POSTFIX', value: '^3' });
      i += 1;
      continue;
    }

    if (ch === '⁻' && s[i + 1] === '¹') {
      tokens.push({ type: 'POSTFIX', value: '^-1' });
      i += 2;
      continue;
    }

    if (ch === '°') {
      tokens.push({ type: 'DEG_MARK', value: '°' });
      i += 1;
      continue;
    }

    if (ch === '′' || ch === "'") {
      tokens.push({ type: 'MIN_MARK', value: '′' });
      i += 1;
      continue;
    }

    if (ch === '″' || ch === '"') {
      tokens.push({ type: 'SEC_MARK', value: '″' });
      i += 1;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'OP', value: ch });
      i += 1;
      continue;
    }

    if (ch === '!' || ch === '%') {
      tokens.push({ type: 'POSTFIX', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      i += 1;
      continue;
    }

    if (isComplex && ch === '∠') {
      tokens.push({ type: 'ANGLE', value: '∠' });
      i += 1;
      continue;
    }

    if (isAlphaChar(ch)) {
      if (isComplex) {
        var ckw = matchKeywordFromList(COMPLEX_KEYWORDS, s, i);
        if (ckw) {
          i += ckw.length;
          tokens.push({ type: 'FUNC', value: ckw.toLowerCase() });
          continue;
        }
      }
      var kw = matchKeywordAt(s, i);
      if (kw) {
        i += kw.length;
        // Support inverse trig/hyperbolic superscript notation like sin⁻¹
        if (s.slice(i, i + 2) === '⁻¹' && (kw === 'sin' || kw === 'cos' || kw === 'tan' || kw === 'sinh' || kw === 'cosh' || kw === 'tanh')) {
          kw = 'a' + kw;
          i += 2;
        }
        if (kw === 'nPr') {
          tokens.push({ type: 'NPR', value: 'P' });
        } else if (kw === 'nCr') {
          tokens.push({ type: 'NCR', value: 'C' });
        } else if (kw === 'pi' || kw === 'PI' || kw === 'Ans' || kw === 'PreAns') {
          tokens.push({ type: 'CONST', value: kw === 'PI' ? 'pi' : kw });
        } else if (FUNC_SET[kw]) {
          tokens.push({ type: 'FUNC', value: kw });
        } else {
          throw new CalcError('Syntax ERROR');
        }
        continue;
      }

      // Single-letter keywords / operators / constants / variables
      if (ch === 'P') {
        tokens.push({ type: 'NPR', value: 'P' });
        i += 1;
        continue;
      }
      if (ch === 'C') {
        tokens.push({ type: 'C_TOK', value: 'C' });
        i += 1;
        continue;
      }
      if (ch === 'e') {
        tokens.push({ type: 'CONST', value: 'e' });
        i += 1;
        continue;
      }
      if (isComplex && ch === 'i') {
        tokens.push({ type: 'IMAG', value: 'i' });
        i += 1;
        continue;
      }
      if (/^[A-FXYMx]$/.test(ch)) {
        tokens.push({ type: 'VAR', value: ch });
        i += 1;
        continue;
      }
      // Consume remaining unknown identifier letters -> Syntax ERROR
      while (i < s.length && isAlphaNumChar(s[i])) i += 1;
      throw new CalcError('Syntax ERROR');
    }

    throw new CalcError('Syntax ERROR');
  }

  return tokens;
}

function degToSinExact(deg) {
  var m = ((deg % 360) + 360) % 360;
  if (Math.abs(m) < 1e-12 || Math.abs(m - 180) < 1e-12 || Math.abs(m - 360) < 1e-12) return 0;
  if (Math.abs(m - 90) < 1e-12) return 1;
  if (Math.abs(m - 270) < 1e-12) return -1;
  if (Math.abs(m - 30) < 1e-12 || Math.abs(m - 150) < 1e-12) return 0.5;
  if (Math.abs(m - 210) < 1e-12 || Math.abs(m - 330) < 1e-12) return -0.5;
  var r = Math.sin((m * Math.PI) / 180);
  return Math.abs(r) < 1e-15 ? 0 : r;
}

function degToCosExact(deg) {
  return degToSinExact(90 - deg);
}

function calcTrig(fnName, x, deg) {
  if (fnName === 'sin') {
    if (deg) return degToSinExact(x);
    var sr = Math.sin(x);
    return Math.abs(sr) < 1e-15 ? 0 : sr;
  }
  if (fnName === 'cos') {
    if (deg) return degToCosExact(x);
    var cr = Math.cos(x);
    return Math.abs(cr) < 1e-15 ? 0 : cr;
  }
  if (fnName === 'tan') {
    if (deg) {
      var m = ((x % 180) + 180) % 180;
      if (Math.abs(m - 90) < 1e-12) throw new CalcError('Math ERROR');
      if (Math.abs(m) < 1e-12 || Math.abs(m - 180) < 1e-12) return 0;
      if (Math.abs(m - 45) < 1e-12) return 1;
      if (Math.abs(m - 135) < 1e-12) return -1;
      return degToSinExact(x) / degToCosExact(x);
    }
    var cosRad = Math.cos(x);
    if (Math.abs(cosRad) < 1e-14) throw new CalcError('Math ERROR');
    var tr = Math.tan(x);
    return Math.abs(tr) < 1e-15 ? 0 : tr;
  }
  return NaN;
}

function calcInvTrig(fnName, x, deg) {
  var rad;
  if (fnName === 'asin' || fnName === 'arcsin') {
    if (x < -1 || x > 1) throw new CalcError('Math ERROR');
    rad = Math.asin(x);
  } else if (fnName === 'acos' || fnName === 'arccos') {
    if (x < -1 || x > 1) throw new CalcError('Math ERROR');
    rad = Math.acos(x);
  } else {
    rad = Math.atan(x);
  }
  if (!deg) return Math.abs(rad) < 1e-15 ? 0 : rad;
  var out = (rad * 180) / Math.PI;
  if (Math.abs(out - Math.round(out)) < 1e-12) return Math.round(out);
  return out;
}

function calcFactorial(n) {
  if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-12) {
    throw new CalcError('Math ERROR');
  }
  var k = Math.round(n);
  if (k > 170) throw new CalcError('Math ERROR');
  var prod = 1;
  for (var i = 2; i <= k; i += 1) prod *= i;
  return prod;
}

function calcComb(isPerm, n, r) {
  if (
    !Number.isFinite(n) ||
    !Number.isFinite(r) ||
    n < 0 ||
    r < 0 ||
    Math.abs(n - Math.round(n)) > 1e-12 ||
    Math.abs(r - Math.round(r)) > 1e-12
  ) {
    throw new CalcError('Math ERROR');
  }
  var nn = Math.round(n);
  var rr = Math.round(r);
  if (rr > nn) throw new CalcError('Math ERROR');
  if (isPerm) {
    var p = 1;
    for (var i = 0; i < rr; i += 1) {
      p *= nn - i;
      if (!Number.isFinite(p)) throw new CalcError('Math ERROR');
    }
    return p;
  }
  var k = Math.min(rr, nn - rr);
  var c = 1;
  for (var j = 1; j <= k; j += 1) {
    c = (c * (nn - k + j)) / j;
    if (!Number.isFinite(c)) throw new CalcError('Math ERROR');
  }
  return Math.round(c);
}

function calcNthRoot(n, x) {
  if (!Number.isFinite(n) || !Number.isFinite(x) || n === 0) throw new CalcError('Math ERROR');
  if (x === 0) {
    if (n < 0) throw new CalcError('Math ERROR');
    return 0;
  }
  if (x < 0) {
    if (Math.abs(n - Math.round(n)) > 1e-12 || Math.abs(Math.round(n) % 2) !== 1) {
      throw new CalcError('Math ERROR');
    }
    return -Math.pow(-x, 1 / Math.round(n));
  }
  var out = Math.pow(x, 1 / n);
  if (!Number.isFinite(out)) throw new CalcError('Math ERROR');
  return out;
}

function applyFunctionCall(name, args, deg) {
  if (name === 'Pol' || name === 'Rec') {
    throw new CalcError('Syntax ERROR');
  }
  if (name === 'log') {
    if (args.length === 1) {
      if (!(args[0] > 0)) throw new CalcError('Math ERROR');
      return Math.log10(args[0]);
    }
    if (args.length === 2) {
      var base = args[0];
      var val = args[1];
      if (!(base > 0) || base === 1 || !(val > 0)) throw new CalcError('Math ERROR');
      if (base === 10) return Math.log10(val);
      return Math.log10(val) / Math.log10(base);
    }
    throw new CalcError('Syntax ERROR');
  }
  if (name === 'nthRoot') {
    if (args.length !== 2) throw new CalcError('Syntax ERROR');
    return calcNthRoot(args[0], args[1]);
  }
  if (name === 'dms') {
    if (args.length === 2 || args.length === 3) {
      var d = args[0];
      var m = args[1];
      var s = args.length === 3 ? args[2] : 0;
      var sign = d < 0 ? -1 : 1;
      return sign * (Math.abs(d) + m / 60 + s / 3600);
    }
    throw new CalcError('Syntax ERROR');
  }
  if (args.length !== 1) throw new CalcError('Syntax ERROR');
  var x = args[0];

  if (name === 'sin' || name === 'cos' || name === 'tan') return calcTrig(name, x, deg);
  if (name === 'asin' || name === 'acos' || name === 'atan' || name === 'arcsin' || name === 'arccos' || name === 'arctan') {
    return calcInvTrig(name, x, deg);
  }
  if (name === 'sinh') return Math.sinh(x);
  if (name === 'cosh') return Math.cosh(x);
  if (name === 'tanh') return Math.tanh(x);
  if (name === 'asinh') return Math.asinh(x);
  if (name === 'acosh') {
    if (x < 1) throw new CalcError('Math ERROR');
    return Math.acosh(x);
  }
  if (name === 'atanh') {
    if (x <= -1 || x >= 1) throw new CalcError('Math ERROR');
    return Math.atanh(x);
  }
  if (name === 'log10') {
    if (!(x > 0)) throw new CalcError('Math ERROR');
    return Math.log10(x);
  }
  if (name === 'ln') {
    if (!(x > 0)) throw new CalcError('Math ERROR');
    return Math.log(x);
  }
  if (name === 'exp') return Math.exp(x);
  if (name === 'abs') return Math.abs(x);
  if (name === 'sqrt') {
    if (x < 0) throw new CalcError('Math ERROR');
    return Math.sqrt(x);
  }
  if (name === 'cbrt') return Math.cbrt(x);
  throw new CalcError('Syntax ERROR');
}

function canStartOperand(tok) {
  if (!tok) return false;
  return (
    tok.type === 'NUMBER' ||
    tok.type === 'CONST' ||
    tok.type === 'IMAG' ||
    tok.type === 'VAR' ||
    tok.type === 'FUNC' ||
    tok.type === 'LPAREN' ||
    tok.type === 'C_TOK'
  );
}

function canStartImplicitMul(prevTok, currTok) {
  if (!prevTok || !currTok) return false;
  var prevEndsValue =
    prevTok.type === 'NUMBER' ||
    prevTok.type === 'CONST' ||
    prevTok.type === 'IMAG' ||
    prevTok.type === 'VAR' ||
    prevTok.type === 'RPAREN' ||
    prevTok.type === 'POSTFIX' ||
    prevTok.type === 'DEG_MARK' ||
    prevTok.type === 'MIN_MARK' ||
    prevTok.type === 'SEC_MARK' ||
    prevTok.type === 'C_TOK';
  if (!prevEndsValue) return false;
  if (currTok.type === 'NUMBER') {
    return prevTok.type === 'RPAREN';
  }
  return (
    currTok.type === 'LPAREN' ||
    currTok.type === 'FUNC' ||
    currTok.type === 'CONST' ||
    currTok.type === 'IMAG' ||
    currTok.type === 'VAR' ||
    currTok.type === 'C_TOK'
  );
}

function resolveVariable(name, vars) {
  if (vars && Object.prototype.hasOwnProperty.call(vars, name)) {
    var v = Number(vars[name]);
    if (!Number.isFinite(v)) throw new CalcError('Math ERROR');
    return v;
  }
  var upper = name.toUpperCase();
  if (vars && Object.prototype.hasOwnProperty.call(vars, upper)) {
    var vu = Number(vars[upper]);
    if (!Number.isFinite(vu)) throw new CalcError('Math ERROR');
    return vu;
  }
  var lower = name.toLowerCase();
  if (vars && Object.prototype.hasOwnProperty.call(vars, lower)) {
    var vl = Number(vars[lower]);
    if (!Number.isFinite(vl)) throw new CalcError('Math ERROR');
    return vl;
  }
  return 0;
}

function createParser(tokens, opts) {
  var pos = 0;
  var deg = opts && opts.deg !== undefined ? Boolean(opts.deg) : true;
  var vars = (opts && opts.vars) || {};
  var ansVal = opts && opts.ans !== undefined && opts.ans !== null ? Number(opts.ans) : 0;
  var preAnsVal = opts && opts.preAns !== undefined && opts.preAns !== null ? Number(opts.preAns) : 0;

  function peek(offset) {
    var idx = pos + (offset || 0);
    return idx < tokens.length ? tokens[idx] : null;
  }

  function consume() {
    var t = tokens[pos];
    pos += 1;
    return t;
  }

  function parseExpression() {
    return parseAddSub();
  }

  function parseAddSub() {
    var left = parseMulDiv();
    while (true) {
      var t = peek();
      if (!t || t.type !== 'OP' || (t.value !== '+' && t.value !== '-')) break;
      consume();
      var right = parseMulDiv();
      left = t.value === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) throw new CalcError('Math ERROR');
    }
    return left;
  }

  function parseMulDiv() {
    var left = parseComb();
    while (true) {
      var t = peek();
      if (!t) break;
      if (t.type === 'OP' && (t.value === '*' || t.value === '/')) {
        consume();
        var right = parseComb();
        if (t.value === '*') {
          left = left * right;
        } else {
          if (right === 0) throw new CalcError('Math ERROR');
          left = left / right;
        }
        if (!Number.isFinite(left)) throw new CalcError('Math ERROR');
      } else {
        var prev = pos > 0 ? tokens[pos - 1] : null;
        if (!canStartImplicitMul(prev, t)) break;
        // Avoid treating C_TOK as implicit mul if C_TOK itself could be binary nCr (handled in parseComb)
        var rightImp = parseComb();
        left = left * rightImp;
        if (!Number.isFinite(left)) throw new CalcError('Math ERROR');
      }
    }
    return left;
  }

  function parseComb() {
    var left = parseUnary();
    while (true) {
      var t = peek();
      if (!t) break;
      if (t.type === 'NPR') {
        consume();
        var rightP = parseUnary();
        left = calcComb(true, left, rightP);
      } else if (t.type === 'NCR' || (t.type === 'C_TOK' && canStartOperand(peek(1)))) {
        consume();
        var rightC = parseUnary();
        left = calcComb(false, left, rightC);
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary() {
    var t = peek();
    if (t && t.type === 'OP' && (t.value === '+' || t.value === '-')) {
      consume();
      var val = parseUnary();
      return t.value === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower() {
    var base = parsePostfix();
    var t = peek();
    if (t && t.type === 'OP' && t.value === '^') {
      consume();
      var exp = parseUnary();
      if (base === 0 && exp === 0) throw new CalcError('Math ERROR');
      var res = Math.pow(base, exp);
      if (!Number.isFinite(res)) throw new CalcError('Math ERROR');
      return res;
    }
    if (t && t.type === 'NTH_ROOT') {
      consume();
      var radicand = parseUnary();
      return calcNthRoot(base, radicand);
    }
    return base;
  }

  function parsePostfix() {
    var val = parsePrimary();
    while (true) {
      var t = peek();
      if (!t || t.type !== 'POSTFIX') break;
      consume();
      if (t.value === '!') {
        val = calcFactorial(val);
      } else if (t.value === '^2') {
        val = val * val;
      } else if (t.value === '^3') {
        val = val * val * val;
      } else if (t.value === '^-1') {
        if (val === 0) throw new CalcError('Math ERROR');
        val = 1 / val;
      } else if (t.value === '%') {
        val = val / 100;
      }
      if (!Number.isFinite(val)) throw new CalcError('Math ERROR');
    }
    return val;
  }

  function parsePrimary() {
    var t = peek();
    if (!t) throw new CalcError('Syntax ERROR');

    if (t.type === 'NUMBER') {
      consume();
      var val = t.value;
      // Optional DMS chain: d° [m′ [s″]]
      if (peek() && peek().type === 'DEG_MARK') {
        consume();
        var mins = 0;
        var secs = 0;
        if (peek() && peek().type === 'NUMBER' && peek(1) && (peek(1).type === 'MIN_MARK' || peek(1).type === 'DEG_MARK')) {
          mins = consume().value;
          consume();
          if (peek() && peek().type === 'NUMBER' && peek(1) && (peek(1).type === 'SEC_MARK' || peek(1).type === 'MIN_MARK' || peek(1).type === 'DEG_MARK')) {
            secs = consume().value;
            consume();
          }
        }
        val = val + mins / 60 + secs / 3600;
      }
      return val;
    }

    if (t.type === 'CONST') {
      consume();
      if (t.value === 'pi') return Math.PI;
      if (t.value === 'e') return Math.E;
      if (t.value === 'Ans') {
        if (!Number.isFinite(ansVal)) throw new CalcError('Math ERROR');
        return ansVal;
      }
      if (t.value === 'PreAns') {
        if (!Number.isFinite(preAnsVal)) throw new CalcError('Math ERROR');
        return preAnsVal;
      }
      throw new CalcError('Syntax ERROR');
    }

    if (t.type === 'VAR' || t.type === 'C_TOK') {
      consume();
      return resolveVariable(t.value, vars);
    }

    if (t.type === 'FUNC') {
      var fnName = consume().value;
      if (peek() && peek().type === 'LPAREN') {
        consume();
        if (peek() && peek().type === 'RPAREN') throw new CalcError('Syntax ERROR');
        var args = [parseExpression()];
        while (peek() && peek().type === 'COMMA') {
          consume();
          args.push(parseExpression());
        }
        // Auto-close missing trailing ')' at EOF (like physical Casio),
        // but reject mismatched extra tokens.
        if (peek()) {
          if (peek().type !== 'RPAREN') throw new CalcError('Syntax ERROR');
          consume();
        }
        return applyFunctionCall(fnName, args, deg);
      }
      // Prefix call without parentheses, e.g. √16, sin 30, ln e^2
      var singleArg = parseUnary();
      return applyFunctionCall(fnName, [singleArg], deg);
    }

    if (t.type === 'LPAREN') {
      consume();
      if (peek() && peek().type === 'RPAREN') throw new CalcError('Syntax ERROR');
      var inner = parseExpression();
      if (peek()) {
        if (peek().type !== 'RPAREN') throw new CalcError('Syntax ERROR');
        consume();
      }
      return inner;
    }

    throw new CalcError('Syntax ERROR');
  }

  return {
    parseAll: function () {
      if (tokens.length === 0) throw new CalcError('Syntax ERROR');
      var res = parseExpression();
      if (pos < tokens.length) throw new CalcError('Syntax ERROR');
      if (!Number.isFinite(res)) throw new CalcError('Math ERROR');
      return res;
    },
    parseArgListTopLevel: function () {
      var args = [parseExpression()];
      while (peek() && peek().type === 'COMMA') {
        consume();
        args.push(parseExpression());
      }
      if (peek()) {
        if (peek().type !== 'RPAREN') throw new CalcError('Syntax ERROR');
        consume();
      }
      if (pos < tokens.length) throw new CalcError('Syntax ERROR');
      return args;
    }
  };
}

function splitTopLevelArgs(inner) {
  var parts = [];
  var depth = 0;
  var start = 0;
  for (var i = 0; i < inner.length; i += 1) {
    var ch = inner[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if ((ch === ',' || ch === '،') && depth === 0) {
      parts.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(inner.slice(start).trim());
  return parts;
}

function autoCloseParenString(s) {
  var depth = 0;
  for (var i = 0; i < s.length; i += 1) {
    if (s[i] === '(') depth += 1;
    else if (s[i] === ')') {
      depth -= 1;
      if (depth < 0) return null;
    }
  }
  var closed = s;
  while (depth > 0) {
    closed += ')';
    depth -= 1;
  }
  return closed;
}

function trySpecialTopLevel(exprStr, opts) {
  var trimmed = normalizeExprString(exprStr).trim();
  if (!trimmed) return null;
  var deg = opts && opts.deg !== undefined ? Boolean(opts.deg) : true;

  // Inline calculus d/dx(expr, x) and ∫(expr, a, b)
  if (trimmed.indexOf('d/dx(') === 0 || trimmed.indexOf('∫(') === 0) {
    var isDeriv = trimmed.indexOf('d/dx(') === 0;
    var prefixLen = isDeriv ? 5 : 2;
    var balanced = autoCloseParenString(trimmed);
    if (!balanced || balanced[balanced.length - 1] !== ')') {
      return makeErrorResult('Syntax ERROR');
    }
    var innerCalc = balanced.slice(prefixLen, -1);
    var parts = splitTopLevelArgs(innerCalc);
    if (isDeriv) {
      if (parts.length !== 2) return makeErrorResult('Syntax ERROR');
      var xRes = evaluateExpression(parts[1], opts);
      if (!xRes.ok || typeof xRes.value !== 'number') return makeErrorResult(xRes.error || 'Syntax ERROR');
      return numericDerivative(parts[0], xRes.value, opts);
    }
    if (parts.length !== 3) return makeErrorResult('Syntax ERROR');
    var aRes = evaluateExpression(parts[1], opts);
    var bRes = evaluateExpression(parts[2], opts);
    if (!aRes.ok || typeof aRes.value !== 'number') return makeErrorResult(aRes.error || 'Syntax ERROR');
    if (!bRes.ok || typeof bRes.value !== 'number') return makeErrorResult(bRes.error || 'Syntax ERROR');
    return numericIntegral(parts[0], aRes.value, bRes.value, opts);
  }

  // Top-level Pol(x, y), Rec(r, theta), and single-arg dms(val)
  var tokens = tokenize(trimmed);
  if (tokens.length >= 2 && tokens[0].type === 'FUNC' && tokens[1].type === 'LPAREN') {
    var fn = tokens[0].value;
    if (fn === 'Pol' || fn === 'Rec' || fn === 'dms') {
      var parser = createParser(tokens.slice(2), opts);
      var args = parser.parseArgListTopLevel();
      if (fn === 'Pol') {
        if (args.length !== 2) return makeErrorResult('Syntax ERROR');
        var px = args[0];
        var py = args[1];
        if (!Number.isFinite(px) || !Number.isFinite(py)) return makeErrorResult('Math ERROR');
        var r = Math.hypot(px, py);
        var thetaRad = Math.atan2(py, px);
        var theta = deg ? (thetaRad * 180) / Math.PI : thetaRad;
        if (Math.abs(theta) < 1e-12) theta = 0;
        if (!Number.isFinite(r) || !Number.isFinite(theta)) return makeErrorResult('Math ERROR');
        return {
          ok: true,
          type: 'polar',
          multi: true,
          value: { r: r, theta: theta },
          r: r,
          theta: theta,
          formatted: 'r = ' + formatDecimalScalar(r) + ', θ = ' + formatDecimalScalar(theta) + (deg ? '°' : ''),
          assignedVars: { X: r, Y: theta },
          exact: null,
          insertable: null,
          error: null
        };
      }
      if (fn === 'Rec') {
        if (args.length !== 2) return makeErrorResult('Syntax ERROR');
        var rr = args[0];
        var ang = args[1];
        if (!Number.isFinite(rr) || !Number.isFinite(ang)) return makeErrorResult('Math ERROR');
        var rx = rr * calcTrig('cos', ang, deg);
        var ry = rr * calcTrig('sin', ang, deg);
        if (Math.abs(rx) < 1e-12) rx = 0;
        if (Math.abs(ry) < 1e-12) ry = 0;
        if (!Number.isFinite(rx) || !Number.isFinite(ry)) return makeErrorResult('Math ERROR');
        return {
          ok: true,
          type: 'rect',
          multi: true,
          value: { x: rx, y: ry },
          x: rx,
          y: ry,
          formatted: 'X = ' + formatDecimalScalar(rx) + ', Y = ' + formatDecimalScalar(ry),
          assignedVars: { X: rx, Y: ry },
          exact: null,
          insertable: null,
          error: null
        };
      }
      if (fn === 'dms' && args.length === 1) {
        var dmsVal = args[0];
        if (!Number.isFinite(dmsVal)) return makeErrorResult('Math ERROR');
        return {
          ok: true,
          type: 'dms',
          multi: false,
          value: dmsVal,
          formatted: formatDms(dmsVal),
          exact: null,
          insertable: null,
          error: null
        };
      }
    }
  }
  return null;
}

function buildScalarResult(val) {
  if (!Number.isFinite(val)) return makeErrorResult('Math ERROR');
  var cleanVal = Math.abs(val) < 1e-12 ? 0 : val;
  var exact = formatExactRationalOrSurd(cleanVal);
  var dec = formatDecimalScalar(cleanVal);
  var insertable = exact && exact.insertable ? exact.insertable : dec;
  return {
    ok: true,
    value: cleanVal,
    exact: exact,
    insertable: insertable,
    error: null
  };
}

export function evaluateExpression(tokensOrExpr, opts) {
  try {
    var options = opts || {};
    var exprStr;
    if (Array.isArray(tokensOrExpr)) {
      if (tokensOrExpr.length === 0) return makeErrorResult('Syntax ERROR');
      if (typeof tokensOrExpr[0] === 'string') {
        exprStr = tokensOrExpr.join('');
      } else {
        var directParser = createParser(tokensOrExpr, options);
        return buildScalarResult(directParser.parseAll());
      }
    } else {
      exprStr = String(tokensOrExpr != null ? tokensOrExpr : '');
    }

    if (!exprStr.trim()) return makeErrorResult('Syntax ERROR');

    var special = trySpecialTopLevel(exprStr, options);
    if (special) return special;

    var tokens = tokenize(exprStr);
    var parser = createParser(tokens, options);
    var val = parser.parseAll();
    return buildScalarResult(val);
  } catch (err) {
    if (err && err.name === 'CalcError') {
      return makeErrorResult(err.errorType);
    }
    return makeErrorResult('Syntax ERROR');
  }
}

function compileProbe(exprStr, opts) {
  var normalized = normalizeExprString(exprStr).trim();
  if (!normalized) return { error: 'Syntax ERROR' };
  var tokens;
  try {
    tokens = tokenize(normalized);
    if (tokens.length === 0) return { error: 'Syntax ERROR' };
    // Validate syntax once with x = 1 before probing numeric domain
    var baseVars = Object.assign({}, (opts && opts.vars) || {}, { x: 1, X: 1 });
    var validateOpts = Object.assign({}, opts || {}, { vars: baseVars });
    createParser(tokens, validateOpts).parseAll();
  } catch (err) {
    if (err && err.name === 'CalcError' && err.errorType === 'Syntax ERROR') {
      return { error: 'Syntax ERROR' };
    }
    if (!tokens || tokens.length === 0) return { error: 'Syntax ERROR' };
  }

  return {
    fn: function (x) {
      var probeVars = Object.assign({}, (opts && opts.vars) || {}, { x: x, X: x });
      var probeOpts = Object.assign({}, opts || {}, { vars: probeVars });
      return createParser(tokens, probeOpts).parseAll();
    }
  };
}

export function numericDerivative(exprStr, xVal, opts) {
  if (typeof xVal !== 'number' || !Number.isFinite(xVal)) return makeErrorResult('Math ERROR');
  var compiled = compileProbe(exprStr, opts);
  if (compiled.error) return makeErrorResult(compiled.error);
  var f = compiled.fn;

  var h = 1e-4 * Math.max(1, Math.abs(xVal));
  try {
    // Verify center point is in domain
    f(xVal);
    var yP2 = f(xVal + 2 * h);
    var yP1 = f(xVal + h);
    var yM1 = f(xVal - h);
    var yM2 = f(xVal - 2 * h);
    var deriv5 = (-yP2 + 8 * yP1 - 8 * yM1 + yM2) / (12 * h);
    if (Number.isFinite(deriv5)) {
      return buildScalarResult(Math.abs(deriv5) < 1e-11 ? 0 : deriv5);
    }
  } catch (err5) {
    if (err5 && err5.name === 'CalcError' && err5.errorType === 'Syntax ERROR') {
      return makeErrorResult('Syntax ERROR');
    }
  }

  // Fallback 2-point central difference with smaller h
  var h2 = 1e-6 * Math.max(1, Math.abs(xVal));
  try {
    f(xVal);
    var deriv2 = (f(xVal + h2) - f(xVal - h2)) / (2 * h2);
    if (Number.isFinite(deriv2)) {
      return buildScalarResult(Math.abs(deriv2) < 1e-11 ? 0 : deriv2);
    }
  } catch (err2) {
    if (err2 && err2.name === 'CalcError') return makeErrorResult(err2.errorType);
  }
  return makeErrorResult('Math ERROR');
}

export function numericIntegral(exprStr, aVal, bVal, opts) {
  if (typeof aVal !== 'number' || !Number.isFinite(aVal) || typeof bVal !== 'number' || !Number.isFinite(bVal)) {
    return makeErrorResult('Math ERROR');
  }
  var compiled = compileProbe(exprStr, opts);
  if (compiled.error) return makeErrorResult(compiled.error);
  var f = compiled.fn;

  if (aVal === bVal) return buildScalarResult(0);

  var n = 400; // even >= 100 for composite Simpson
  var h = (bVal - aVal) / n;
  try {
    var sum = f(aVal) + f(bVal);
    for (var i = 1; i < n; i += 1) {
      var x = aVal + i * h;
      var coef = i % 2 === 0 ? 2 : 4;
      sum += coef * f(x);
    }
    var area = (h / 3) * sum;
    if (!Number.isFinite(area)) return makeErrorResult('Math ERROR');
    return buildScalarResult(Math.abs(area) < 1e-11 ? 0 : area);
  } catch (err) {
    if (err && err.name === 'CalcError') return makeErrorResult(err.errorType);
    return makeErrorResult('Math ERROR');
  }
}

function tryEvalSafe(fn, x) {
  try {
    var y = fn(x);
    return Number.isFinite(y) ? y : NaN;
  } catch (err) {
    if (err && err.name === 'CalcError' && err.errorType === 'Syntax ERROR') {
      throw err;
    }
    return NaN;
  }
}

function runDampedNewton(f, x0) {
  var x = x0;
  for (var iter = 0; iter < 60; iter += 1) {
    var fx = tryEvalSafe(f, x);
    if (!Number.isFinite(fx)) return NaN;
    if (Math.abs(fx) < 1e-12) return x;

    var h = 1e-6 * Math.max(1, Math.abs(x));
    var fPlus = tryEvalSafe(f, x + h);
    var fMinus = tryEvalSafe(f, x - h);
    var dfx = (fPlus - fMinus) / (2 * h);
    if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-14) return NaN;

    var step = fx / dfx;
    var maxStep = 100 * Math.max(1, Math.abs(x));
    if (Math.abs(step) > maxStep) step = (step > 0 ? 1 : -1) * maxStep;

    var accepted = false;
    var alpha = 1;
    for (var d = 0; d < 8; d += 1) {
      var xNext = x - alpha * step;
      var fNext = tryEvalSafe(f, xNext);
      if (Number.isFinite(fNext) && (Math.abs(fNext) < Math.abs(fx) || Math.abs(fNext) < 1e-10)) {
        x = xNext;
        accepted = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!accepted) {
      x = x - step;
    }
    if (Math.abs(step) < 1e-12 && Math.abs(fx) < 1e-9) return x;
  }
  var fFinal = tryEvalSafe(f, x);
  return Number.isFinite(fFinal) && Math.abs(fFinal) < 1e-8 ? x : NaN;
}

function runSecant(f, x0, x1) {
  var a = x0;
  var b = x1;
  var fa = tryEvalSafe(f, a);
  var fb = tryEvalSafe(f, b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return NaN;

  for (var iter = 0; iter < 80; iter += 1) {
    if (Math.abs(fb) < 1e-12) return b;
    var denom = fb - fa;
    if (Math.abs(denom) < 1e-15) break;
    var next = b - fb * ((b - a) / denom);
    if (!Number.isFinite(next)) break;
    var fNext = tryEvalSafe(f, next);
    if (!Number.isFinite(fNext)) break;
    a = b;
    fa = fb;
    b = next;
    fb = fNext;
    if (Math.abs(b - a) < 1e-12 && Math.abs(fb) < 1e-9) return b;
  }
  return Number.isFinite(fb) && Math.abs(fb) < 1e-8 ? b : NaN;
}

export function solveScalarEquation(exprStr, guessVal, opts) {
  var guess = guessVal === undefined || guessVal === null ? 0 : Number(guessVal);
  if (!Number.isFinite(guess)) return makeErrorResult('Math ERROR');

  var raw = normalizeExprString(exprStr).trim();
  if (!raw) return makeErrorResult('Syntax ERROR');

  var eqParts = raw.split('=');
  if (eqParts.length > 2) return makeErrorResult('Syntax ERROR');

  var targetExpr = eqParts.length === 2 ? '(' + eqParts[0] + ') - (' + eqParts[1] + ')' : eqParts[0];
  if (!eqParts[0].trim() || (eqParts.length === 2 && !eqParts[1].trim())) {
    return makeErrorResult('Syntax ERROR');
  }

  var compiled = compileProbe(targetExpr, opts);
  if (compiled.error) return makeErrorResult(compiled.error);
  var f = compiled.fn;

  try {
    var root = runDampedNewton(f, guess);
    if (!Number.isFinite(root)) {
      var delta = Math.abs(guess) > 1 ? 0.05 * Math.abs(guess) : 0.1;
      root = runSecant(f, guess, guess + delta);
    }
    if (!Number.isFinite(root)) {
      var offsets = [0.5, -0.5, 1, -1, 2, -2, 5, -5];
      for (var i = 0; i < offsets.length; i += 1) {
        root = runDampedNewton(f, guess + offsets[i]);
        if (Number.isFinite(root)) break;
        root = runSecant(f, guess + offsets[i], guess + offsets[i] + 0.1);
        if (Number.isFinite(root)) break;
      }
    }

    if (!Number.isFinite(root)) return makeErrorResult('Math ERROR');
    var residual = tryEvalSafe(f, root);
    if (!Number.isFinite(residual) || Math.abs(residual) > 1e-7) return makeErrorResult('Math ERROR');

    if (Math.abs(root) < 1e-12 && Math.abs(tryEvalSafe(f, 0)) < 1e-10) {
      root = 0;
    }
    return buildScalarResult(root);
  } catch (err) {
    if (err && err.name === 'CalcError' && err.errorType === 'Syntax ERROR') {
      return makeErrorResult('Syntax ERROR');
    }
    return makeErrorResult('Math ERROR');
  }
}

export function getInsertableScalar(result) {
  if (!result || result.ok !== true) return null;
  if (
    result.multi ||
    result.type === 'polar' ||
    result.type === 'rect' ||
    result.type === 'dms' ||
    result.type === 'complex' ||
    result.type === 'matrix' ||
    result.type === 'vector' ||
    result.type === 'table' ||
    result.type === 'eqn' ||
    Array.isArray(result.roots) ||
    Array.isArray(result.rows) ||
    Array.isArray(result.matrix) ||
    Array.isArray(result.vector) ||
    typeof result.re === 'number' ||
    typeof result.status === 'string' ||
    typeof result.scalar === 'number'
  ) {
    return null;
  }
  if (typeof result.value !== 'number' || !Number.isFinite(result.value)) return null;
  if (typeof result.insertable === 'string' && result.insertable.length > 0) {
    if (/^-?(?:[0-9]+(?:\.[0-9]+)?|[0-9]*√[0-9]+|[0-9]*π)(?:\/[0-9]+)?$/.test(result.insertable)) {
      return result.insertable;
    }
  }
  var dec = formatDecimalScalar(result.value);
  if (!dec || dec.indexOf('e') !== -1 || dec.indexOf('E') !== -1) return null;
  return dec;
}

// ---------------------------------------------------------------------------
// Task 2: CMPLX, EQN (Linear 2x2/3x3, Quadratic Exact, Cubic), MATRIX, VECTOR, TABLE
// ---------------------------------------------------------------------------

function cleanNearZero(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return val;
  return Math.abs(val) < 1e-12 ? 0 : val;
}

function formatScalarExactOrDec(val) {
  var v = cleanNearZero(val);
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  var ex = formatExactRationalOrSurd(v);
  return ex ? ex.text : formatDecimalScalar(v);
}

function toSignedRational(val, maxDen, tol) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) < 1e-12) return { num: 0, den: 1 };
  var sign = val < 0 ? -1 : 1;
  var rat = approxRational(Math.abs(val), maxDen || 1000, tol || 1e-9);
  if (!rat) return null;
  return { num: sign * rat.num, den: rat.den };
}

function lcmInt(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  if (a === 0 || b === 0) return 0;
  return (a / gcd(a, b)) * b;
}

function formatComplexDecimal(reIn, imIn) {
  var re = cleanNearZero(reIn);
  var im = cleanNearZero(imIn);
  if (im === 0) return formatDecimalScalar(re);
  if (re === 0) {
    if (Math.abs(im - 1) < 1e-12) return 'i';
    if (Math.abs(im + 1) < 1e-12) return '-i';
    return formatDecimalScalar(im) + 'i';
  }
  var reStr = formatDecimalScalar(re);
  var absIm = Math.abs(im);
  var imPart = Math.abs(absIm - 1) < 1e-12 ? 'i' : formatDecimalScalar(absIm) + 'i';
  return reStr + (im > 0 ? '+' : '-') + imPart;
}

function formatComplexExactOrDec(reIn, imIn) {
  var re = cleanNearZero(reIn);
  var im = cleanNearZero(imIn);
  var reExact = re === 0 ? { text: '0' } : formatExactRationalOrSurd(re);
  var imExact = im === 0 ? { text: '0' } : formatExactRationalOrSurd(im);
  if (!reExact || !imExact) return formatComplexDecimal(re, im);

  if (im === 0) return reExact.text;
  if (re === 0) {
    if (Math.abs(im - 1) < 1e-12) return 'i';
    if (Math.abs(im + 1) < 1e-12) return '-i';
    return imExact.text + 'i';
  }
  var absIm = Math.abs(im);
  var imPart;
  if (Math.abs(absIm - 1) < 1e-12) {
    imPart = 'i';
  } else {
    var absImExact = formatExactRationalOrSurd(absIm);
    if (!absImExact) return formatComplexDecimal(re, im);
    imPart = absImExact.text + 'i';
  }
  return reExact.text + (im > 0 ? '+' : '-') + imPart;
}

function cAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

function cSub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

function cMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function cDiv(a, b) {
  var denom = b.re * b.re + b.im * b.im;
  if (denom === 0 || !Number.isFinite(denom)) throw new CalcError('Math ERROR');
  var re = (a.re * b.re + a.im * b.im) / denom;
  var im = (a.im * b.re - a.re * b.im) / denom;
  if (!Number.isFinite(re) || !Number.isFinite(im)) throw new CalcError('Math ERROR');
  return { re: re, im: im };
}

function cPowInt(base, n) {
  if (base.re === 0 && base.im === 0) {
    if (n <= 0) throw new CalcError('Math ERROR');
    return { re: 0, im: 0 };
  }
  if (n === 0) return { re: 1, im: 0 };
  var neg = n < 0;
  var exp = Math.abs(n);
  var acc = { re: 1, im: 0 };
  var cur = { re: base.re, im: base.im };
  while (exp > 0) {
    if (exp % 2 === 1) acc = cMul(acc, cur);
    exp = Math.floor(exp / 2);
    if (exp > 0) cur = cMul(cur, cur);
  }
  if (!Number.isFinite(acc.re) || !Number.isFinite(acc.im)) throw new CalcError('Math ERROR');
  return neg ? cDiv({ re: 1, im: 0 }, acc) : acc;
}

function cSqrt(z) {
  var re = cleanNearZero(z.re);
  var im = cleanNearZero(z.im);
  if (im === 0) {
    if (re >= 0) return { re: Math.sqrt(re), im: 0 };
    return { re: 0, im: Math.sqrt(-re) };
  }
  var r = Math.hypot(re, im);
  var outRe = Math.sqrt((r + re) / 2);
  var outIm = (im < 0 ? -1 : 1) * Math.sqrt((r - re) / 2);
  return { re: outRe, im: outIm };
}

function cPow(base, exp) {
  var bIm = cleanNearZero(base.im);
  var eIm = cleanNearZero(exp.im);
  if (eIm !== 0) throw new CalcError('Math ERROR');
  if (Math.abs(exp.re - Math.round(exp.re)) < 1e-12 && Math.abs(exp.re) <= 1e9) {
    return cPowInt(base, Math.round(exp.re));
  }
  if (bIm !== 0) throw new CalcError('Math ERROR');
  if (base.re === 0 && exp.re <= 0) throw new CalcError('Math ERROR');
  if (base.re < 0) {
    if (Math.abs(exp.re - 0.5) < 1e-12) return { re: 0, im: Math.sqrt(-base.re) };
    throw new CalcError('Math ERROR');
  }
  var val = Math.pow(base.re, exp.re);
  if (!Number.isFinite(val)) throw new CalcError('Math ERROR');
  return { re: val, im: 0 };
}

function resolveComplexVar(name, vars) {
  var key = null;
  if (vars) {
    if (Object.prototype.hasOwnProperty.call(vars, name)) key = name;
    else if (Object.prototype.hasOwnProperty.call(vars, name.toUpperCase())) key = name.toUpperCase();
    else if (Object.prototype.hasOwnProperty.call(vars, name.toLowerCase())) key = name.toLowerCase();
  }
  if (!key) return { re: 0, im: 0 };
  var raw = vars[key];
  if (raw && typeof raw === 'object' && typeof raw.re === 'number') {
    var r0 = Number(raw.re);
    var i0 = Number(raw.im || 0);
    if (!Number.isFinite(r0) || !Number.isFinite(i0)) throw new CalcError('Math ERROR');
    return { re: r0, im: i0 };
  }
  var v = Number(raw);
  if (!Number.isFinite(v)) throw new CalcError('Math ERROR');
  return { re: v, im: 0 };
}

function applyComplexFunctionCall(name, args, deg) {
  if (name === 'conjg') {
    if (args.length !== 1) throw new CalcError('Syntax ERROR');
    return { re: args[0].re, im: -args[0].im };
  }
  if (name === 'abs') {
    if (args.length !== 1) throw new CalcError('Syntax ERROR');
    return { re: Math.hypot(args[0].re, args[0].im), im: 0 };
  }
  if (name === 'arg') {
    if (args.length !== 1) throw new CalcError('Syntax ERROR');
    var zr = cleanNearZero(args[0].re);
    var zi = cleanNearZero(args[0].im);
    if (zr === 0 && zi === 0) throw new CalcError('Math ERROR');
    var angRad = Math.atan2(zi, zr);
    var ang = deg ? (angRad * 180) / Math.PI : angRad;
    return { re: cleanNearZero(ang), im: 0 };
  }
  if (name === 'sqrt') {
    if (args.length !== 1) throw new CalcError('Syntax ERROR');
    return cSqrt(args[0]);
  }
  if (name === 'exp' && args.length === 1) {
    var ea = Math.exp(args[0].re);
    var outRe = ea * Math.cos(args[0].im);
    var outIm = ea * Math.sin(args[0].im);
    if (!Number.isFinite(outRe) || !Number.isFinite(outIm)) throw new CalcError('Math ERROR');
    return { re: outRe, im: outIm };
  }
  var realArgs = [];
  for (var i = 0; i < args.length; i += 1) {
    if (Math.abs(args[i].im) >= 1e-12) throw new CalcError('Math ERROR');
    realArgs.push(args[i].re);
  }
  return { re: applyFunctionCall(name, realArgs, deg), im: 0 };
}

function createComplexParser(tokens, opts) {
  var pos = 0;
  var deg = opts && opts.deg !== undefined ? Boolean(opts.deg) : true;
  var vars = (opts && opts.vars) || {};
  var ansRaw = opts && opts.ans !== undefined && opts.ans !== null ? opts.ans : 0;
  var preAnsRaw = opts && opts.preAns !== undefined && opts.preAns !== null ? opts.preAns : 0;

  function toComplexConst(val) {
    if (val && typeof val === 'object' && typeof val.re === 'number') {
      var r = Number(val.re);
      var im = Number(val.im || 0);
      if (!Number.isFinite(r) || !Number.isFinite(im)) throw new CalcError('Math ERROR');
      return { re: r, im: im };
    }
    var n = Number(val);
    if (!Number.isFinite(n)) throw new CalcError('Math ERROR');
    return { re: n, im: 0 };
  }

  function peek(offset) {
    var idx = pos + (offset || 0);
    return idx < tokens.length ? tokens[idx] : null;
  }

  function consume() {
    var t = tokens[pos];
    pos += 1;
    return t;
  }

  function parseExpression() {
    return parseAddSub();
  }

  function parseAddSub() {
    var left = parseMulDiv();
    while (true) {
      var t = peek();
      if (!t || t.type !== 'OP' || (t.value !== '+' && t.value !== '-')) break;
      consume();
      var right = parseMulDiv();
      left = t.value === '+' ? cAdd(left, right) : cSub(left, right);
    }
    return left;
  }

  function parseMulDiv() {
    var left = parseUnary();
    while (true) {
      var t = peek();
      if (!t) break;
      if (t.type === 'OP' && (t.value === '*' || t.value === '/')) {
        consume();
        var right = parseUnary();
        left = t.value === '*' ? cMul(left, right) : cDiv(left, right);
      } else {
        var prev = pos > 0 ? tokens[pos - 1] : null;
        if (!canStartImplicitMul(prev, t)) break;
        var rightImp = parseUnary();
        left = cMul(left, rightImp);
      }
    }
    return left;
  }

  function parseUnary() {
    var t = peek();
    if (t && t.type === 'OP' && (t.value === '+' || t.value === '-')) {
      consume();
      var val = parseUnary();
      return t.value === '-' ? { re: -val.re, im: -val.im } : val;
    }
    return parseAngle();
  }

  function parseAngle() {
    var left = parsePower();
    var t = peek();
    if (t && t.type === 'ANGLE') {
      consume();
      var right = parseUnary();
      if (Math.abs(left.im) >= 1e-12 || Math.abs(right.im) >= 1e-12) {
        throw new CalcError('Math ERROR');
      }
      var r = left.re;
      var ang = right.re;
      var cx = r * calcTrig('cos', ang, deg);
      var cy = r * calcTrig('sin', ang, deg);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) throw new CalcError('Math ERROR');
      return { re: cx, im: cy };
    }
    return left;
  }

  function parsePower() {
    var base = parsePostfix();
    var t = peek();
    if (t && t.type === 'OP' && t.value === '^') {
      consume();
      var exp = parseUnary();
      return cPow(base, exp);
    }
    if (t && t.type === 'NTH_ROOT') {
      consume();
      var radicand = parseUnary();
      if (Math.abs(base.im) >= 1e-12 || Math.abs(radicand.im) >= 1e-12) throw new CalcError('Math ERROR');
      return { re: calcNthRoot(base.re, radicand.re), im: 0 };
    }
    return base;
  }

  function parsePostfix() {
    var val = parsePrimary();
    while (true) {
      var t = peek();
      if (!t || t.type !== 'POSTFIX') break;
      consume();
      if (t.value === '^2') {
        val = cMul(val, val);
      } else if (t.value === '^3') {
        val = cMul(cMul(val, val), val);
      } else if (t.value === '^-1') {
        val = cDiv({ re: 1, im: 0 }, val);
      } else if (t.value === '!') {
        if (Math.abs(val.im) >= 1e-12) throw new CalcError('Math ERROR');
        val = { re: calcFactorial(val.re), im: 0 };
      } else if (t.value === '%') {
        if (Math.abs(val.im) >= 1e-12) throw new CalcError('Math ERROR');
        val = { re: val.re / 100, im: 0 };
      }
      if (!Number.isFinite(val.re) || !Number.isFinite(val.im)) throw new CalcError('Math ERROR');
    }
    return val;
  }

  function parsePrimary() {
    var t = peek();
    if (!t) throw new CalcError('Syntax ERROR');

    if (t.type === 'NUMBER') {
      consume();
      var val = t.value;
      if (peek() && peek().type === 'DEG_MARK') {
        consume();
        var mins = 0;
        var secs = 0;
        if (peek() && peek().type === 'NUMBER' && peek(1) && (peek(1).type === 'MIN_MARK' || peek(1).type === 'DEG_MARK')) {
          mins = consume().value;
          consume();
          if (peek() && peek().type === 'NUMBER' && peek(1) && (peek(1).type === 'SEC_MARK' || peek(1).type === 'MIN_MARK' || peek(1).type === 'DEG_MARK')) {
            secs = consume().value;
            consume();
          }
        }
        val = val + mins / 60 + secs / 3600;
      }
      return { re: val, im: 0 };
    }

    if (t.type === 'IMAG') {
      consume();
      return { re: 0, im: 1 };
    }

    if (t.type === 'CONST') {
      consume();
      if (t.value === 'pi') return { re: Math.PI, im: 0 };
      if (t.value === 'e') return { re: Math.E, im: 0 };
      if (t.value === 'Ans') return toComplexConst(ansRaw);
      if (t.value === 'PreAns') return toComplexConst(preAnsRaw);
      throw new CalcError('Syntax ERROR');
    }

    if (t.type === 'VAR' || t.type === 'C_TOK') {
      consume();
      return resolveComplexVar(t.value, vars);
    }

    if (t.type === 'FUNC') {
      var fnName = consume().value;
      if (peek() && peek().type === 'LPAREN') {
        consume();
        if (peek() && peek().type === 'RPAREN') throw new CalcError('Syntax ERROR');
        var args = [parseExpression()];
        while (peek() && peek().type === 'COMMA') {
          consume();
          args.push(parseExpression());
        }
        if (peek()) {
          if (peek().type !== 'RPAREN') throw new CalcError('Syntax ERROR');
          consume();
        }
        return applyComplexFunctionCall(fnName, args, deg);
      }
      var singleArg = parseUnary();
      return applyComplexFunctionCall(fnName, [singleArg], deg);
    }

    if (t.type === 'LPAREN') {
      consume();
      if (peek() && peek().type === 'RPAREN') throw new CalcError('Syntax ERROR');
      var inner = parseExpression();
      if (peek()) {
        if (peek().type !== 'RPAREN') throw new CalcError('Syntax ERROR');
        consume();
      }
      return inner;
    }

    throw new CalcError('Syntax ERROR');
  }

  return {
    parseAll: function () {
      if (tokens.length === 0) throw new CalcError('Syntax ERROR');
      var res = parseExpression();
      if (pos < tokens.length) throw new CalcError('Syntax ERROR');
      if (!Number.isFinite(res.re) || !Number.isFinite(res.im)) throw new CalcError('Math ERROR');
      return res;
    }
  };
}

export function evaluateComplexExpression(exprStr, opts) {
  try {
    var options = opts || {};
    var deg = options.deg !== undefined ? Boolean(options.deg) : true;
    var raw = String(exprStr != null ? exprStr : '');
    if (!raw.trim()) {
      return { ok: false, re: NaN, im: NaN, displayExact: null, displayDec: null, polarText: null, error: 'Syntax ERROR' };
    }
    var tokens = tokenize(raw, { complex: true });
    var res = createComplexParser(tokens, options).parseAll();
    var re = cleanNearZero(res.re);
    var im = cleanNearZero(res.im);
    var r = cleanNearZero(Math.hypot(re, im));
    var thetaRad = r === 0 ? 0 : Math.atan2(im, re);
    var theta = cleanNearZero(deg ? (thetaRad * 180) / Math.PI : thetaRad);
    var polarText = formatDecimalScalar(r) + '∠' + formatDecimalScalar(theta) + (deg ? '°' : '');
    var displayDec = formatComplexDecimal(re, im);
    var displayExact = formatComplexExactOrDec(re, im);
    return {
      ok: true,
      re: re,
      im: im,
      displayExact: displayExact,
      displayDec: displayDec,
      polarText: polarText,
      error: null
    };
  } catch (err) {
    var errType = err && err.name === 'CalcError' ? err.errorType : 'Syntax ERROR';
    return { ok: false, re: NaN, im: NaN, displayExact: null, displayDec: null, polarText: null, error: errType };
  }
}

export function solveLinear2x2(a1, b1, c1, a2, b2, c2) {
  var vals = [a1, b1, c1, a2, b2, c2];
  for (var i = 0; i < vals.length; i += 1) {
    if (typeof vals[i] !== 'number' || !Number.isFinite(vals[i])) {
      return { ok: false, status: 'none', x: NaN, y: NaN, xExact: null, yExact: null, error: 'Math ERROR' };
    }
  }
  var det = a1 * b2 - a2 * b1;
  var dx = c1 * b2 - c2 * b1;
  var dy = a1 * c2 - a2 * c1;
  var detScale = Math.max(1, Math.abs(a1 * b2) + Math.abs(a2 * b1));
  if (Math.abs(det) < 1e-12 * detScale) {
    var allA = Math.max(Math.abs(a1), Math.abs(b1), Math.abs(a2), Math.abs(b2));
    if (allA < 1e-12) {
      var status0 = Math.abs(c1) < 1e-12 && Math.abs(c2) < 1e-12 ? 'infinite' : 'none';
      return { ok: true, status: status0, x: null, y: null, xExact: null, yExact: null, error: null };
    }
    var rhsScale = Math.max(1, Math.abs(c1 * b2) + Math.abs(c2 * b1), Math.abs(a1 * c2) + Math.abs(a2 * c1));
    var isInf = Math.abs(dx) < 1e-11 * rhsScale && Math.abs(dy) < 1e-11 * rhsScale;
    return { ok: true, status: isInf ? 'infinite' : 'none', x: null, y: null, xExact: null, yExact: null, error: null };
  }
  var x = cleanNearZero(dx / det);
  var y = cleanNearZero(dy / det);
  return {
    ok: true,
    status: 'unique',
    x: x,
    y: y,
    xExact: formatScalarExactOrDec(x),
    yExact: formatScalarExactOrDec(y),
    error: null
  };
}

export function solveLinear3x3(rows) {
  if (!Array.isArray(rows) || rows.length !== 3) {
    return { ok: false, status: 'none', x: NaN, y: NaN, z: NaN, xExact: null, yExact: null, zExact: null, error: 'Math ERROR' };
  }
  var M = [];
  var maxAbsA = 0;
  var maxAbsAll = 0;
  for (var r = 0; r < 3; r += 1) {
    if (!Array.isArray(rows[r]) || rows[r].length !== 4) {
      return { ok: false, status: 'none', x: NaN, y: NaN, z: NaN, xExact: null, yExact: null, zExact: null, error: 'Math ERROR' };
    }
    var rowCopy = [];
    for (var c = 0; c < 4; c += 1) {
      var v = rows[r][c];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        return { ok: false, status: 'none', x: NaN, y: NaN, z: NaN, xExact: null, yExact: null, zExact: null, error: 'Math ERROR' };
      }
      rowCopy.push(v);
      var av = Math.abs(v);
      if (c < 3 && av > maxAbsA) maxAbsA = av;
      if (av > maxAbsAll) maxAbsAll = av;
    }
    M.push(rowCopy);
  }

  var epsA = 1e-11 * Math.max(1, maxAbsA);
  var epsAll = 1e-10 * Math.max(1, maxAbsAll);
  var pivotRow = 0;

  for (var col = 0; col < 3; col += 1) {
    var bestRow = pivotRow;
    var bestVal = Math.abs(M[pivotRow][col]);
    for (var r2 = pivotRow + 1; r2 < 3; r2 += 1) {
      if (Math.abs(M[r2][col]) > bestVal) {
        bestVal = Math.abs(M[r2][col]);
        bestRow = r2;
      }
    }
    if (bestVal <= epsA) continue;
    if (bestRow !== pivotRow) {
      var tmp = M[pivotRow];
      M[pivotRow] = M[bestRow];
      M[bestRow] = tmp;
    }
    var pivot = M[pivotRow][col];
    for (var k = col; k < 4; k += 1) {
      M[pivotRow][k] = M[pivotRow][k] / pivot;
    }
    for (var r3 = 0; r3 < 3; r3 += 1) {
      if (r3 === pivotRow) continue;
      var factor = M[r3][col];
      if (factor === 0) continue;
      for (var k2 = col; k2 < 4; k2 += 1) {
        M[r3][k2] -= factor * M[pivotRow][k2];
      }
    }
    pivotRow += 1;
  }

  for (var rr = pivotRow; rr < 3; rr += 1) {
    if (Math.abs(M[rr][3]) > epsAll) {
      return { ok: true, status: 'none', x: null, y: null, z: null, xExact: null, yExact: null, zExact: null, error: null };
    }
  }
  if (pivotRow < 3) {
    return { ok: true, status: 'infinite', x: null, y: null, z: null, xExact: null, yExact: null, zExact: null, error: null };
  }

  var x = cleanNearZero(M[0][3]);
  var y = cleanNearZero(M[1][3]);
  var z = cleanNearZero(M[2][3]);
  return {
    ok: true,
    status: 'unique',
    x: x,
    y: y,
    z: z,
    xExact: formatScalarExactOrDec(x),
    yExact: formatScalarExactOrDec(y),
    zExact: formatScalarExactOrDec(z),
    error: null
  };
}

function formatIntegerFraction(num, den) {
  if (num === 0) return { exactText: '0', exactHtml: '0' };
  var g = gcd(Math.abs(num), den);
  var n = num / g;
  var d = den / g;
  if (d === 1) return { exactText: String(n), exactHtml: String(n) };
  var sign = n < 0 ? '-' : '';
  return {
    exactText: n + '/' + d,
    exactHtml: sign + buildFractionHtml(String(Math.abs(n)), String(d))
  };
}

function buildQuadraticSymbolicPair(a, b, c) {
  var ra = toSignedRational(a, 1000, 1e-9);
  var rb = toSignedRational(b, 1000, 1e-9);
  var rc = toSignedRational(c, 1000, 1e-9);
  if (!ra || !rb || !rc) return null;
  if (Math.abs(a - ra.num / ra.den) > 1e-9 || Math.abs(b - rb.num / rb.den) > 1e-9 || Math.abs(c - rc.num / rc.den) > 1e-9) {
    return null;
  }
  var L = lcmInt(lcmInt(ra.den, rb.den), rc.den);
  if (!(L > 0) || L > 1e6) return null;
  var A = ra.num * (L / ra.den);
  var B = rb.num * (L / rb.den);
  var C = rc.num * (L / rc.den);
  if (A === 0) return null;
  if (A < 0) {
    A = -A;
    B = -B;
    C = -C;
  }
  if (Math.abs(A) > 1e6 || Math.abs(B) > 1e6 || Math.abs(C) > 1e6) return null;
  var delta = B * B - 4 * A * C;
  if (Math.abs(delta) > 1e12) return null;

  var D = 2 * A;
  var P = -B;

  if (delta === 0) {
    return [formatIntegerFraction(P, D)];
  }

  var isComplex = delta < 0;
  var fac = factorSquarePart(Math.abs(delta));
  var Q = fac.sq;
  var r = fac.sf;
  var g = gcd(gcd(Math.abs(P), Q), D);
  var p = P / g;
  var q = Q / g;
  var s = D / g;

  // Rational roots or rational complex parts (r === 1)
  if (r === 1) {
    if (!isComplex) {
      return [
        formatIntegerFraction(p + q, s),
        formatIntegerFraction(p - q, s)
      ];
    }
    var qCoef = q === 1 ? '' : String(q);
    if (p === 0) {
      var imText = s === 1 ? qCoef + 'i' : q + '/' + s + 'i';
      var imHtml = s === 1 ? qCoef + 'i' : buildFractionHtml(String(q), String(s)) + 'i';
      return [
        { exactText: imText, exactHtml: imHtml },
        { exactText: '-' + imText, exactHtml: '-' + imHtml }
      ];
    }
    if (s === 1) {
      return [
        { exactText: p + '+' + qCoef + 'i', exactHtml: p + '+' + qCoef + 'i' },
        { exactText: p + '-' + qCoef + 'i', exactHtml: p + '-' + qCoef + 'i' }
      ];
    }
    return [
      { exactText: '(' + p + '+' + qCoef + 'i)/' + s, exactHtml: buildFractionHtml(p + '+' + qCoef + 'i', String(s)) },
      { exactText: '(' + p + '-' + qCoef + 'i)/' + s, exactHtml: buildFractionHtml(p + '-' + qCoef + 'i', String(s)) }
    ];
  }

  // Compound surd roots: (p ± q√r)/s or (p ± q√r i)/s
  var iSuffix = isComplex ? 'i' : '';
  var surdCoef = q === 1 ? '' : String(q);
  var surdText = surdCoef + '√' + r + iSuffix;
  var surdHtml = surdCoef + buildSqrtHtml(r) + iSuffix;

  if (p === 0) {
    var t0 = s === 1 ? surdText : surdText + '/' + s;
    var h0 = s === 1 ? surdHtml : buildFractionHtml(surdHtml, String(s));
    return [
      { exactText: t0, exactHtml: h0 },
      { exactText: '-' + t0, exactHtml: '-' + h0 }
    ];
  }
  if (s === 1) {
    return [
      { exactText: p + '+' + surdText, exactHtml: p + '+' + surdHtml },
      { exactText: p + '-' + surdText, exactHtml: p + '-' + surdHtml }
    ];
  }
  return [
    { exactText: '(' + p + '+' + surdText + ')/' + s, exactHtml: buildFractionHtml(p + '+' + surdHtml, String(s)) },
    { exactText: '(' + p + '-' + surdText + ')/' + s, exactHtml: buildFractionHtml(p + '-' + surdHtml, String(s)) }
  ];
}

export function solveQuadraticExact(a, b, c) {
  if (
    typeof a !== 'number' || !Number.isFinite(a) ||
    typeof b !== 'number' || !Number.isFinite(b) ||
    typeof c !== 'number' || !Number.isFinite(c) ||
    Math.abs(a) < 1e-15
  ) {
    return { ok: false, roots: [], vertex: null, error: 'Math ERROR' };
  }

  var vx = cleanNearZero(-b / (2 * a));
  var vy = cleanNearZero(c - (b * b) / (4 * a));
  var vertex = {
    x: vx,
    y: vy,
    xExact: formatScalarExactOrDec(vx),
    yExact: formatScalarExactOrDec(vy)
  };

  var disc = b * b - 4 * a * c;
  var discScale = Math.max(1, b * b, 4 * Math.abs(a * c));
  var numericRoots = [];

  if (Math.abs(disc) < 1e-12 * discScale) {
    numericRoots.push({ re: vx, im: 0 });
  } else if (disc > 0) {
    var sqrtD = Math.sqrt(disc);
    var rHigh;
    var rLow;
    if (b !== 0) {
      // Avoid catastrophic cancellation when b^2 >> 4ac; match symbolic A > 0 order (larger root first)
      var qStable = -0.5 * (b + (b >= 0 ? 1 : -1) * sqrtD);
      var s1 = qStable / a;
      var s2 = c / qStable;
      rHigh = Math.max(s1, s2);
      rLow = Math.min(s1, s2);
    } else {
      rHigh = Math.abs(sqrtD / (2 * a));
      rLow = -rHigh;
    }
    numericRoots.push({ re: cleanNearZero(rHigh), im: 0 });
    numericRoots.push({ re: cleanNearZero(rLow), im: 0 });
  } else {
    var imMag = Math.abs(Math.sqrt(-disc) / (2 * a));
    numericRoots.push({ re: vx, im: imMag });
    numericRoots.push({ re: vx, im: -imMag });
  }

  var sym = buildQuadraticSymbolicPair(a, b, c);
  var roots = [];
  for (var i = 0; i < numericRoots.length; i += 1) {
    var nr = numericRoots[i];
    var decText = formatComplexDecimal(nr.re, nr.im);
    var exactText;
    var exactHtml;
    if (sym && sym.length === numericRoots.length) {
      exactText = sym[i].exactText;
      exactHtml = sym[i].exactHtml;
    } else if (nr.im === 0) {
      var ex = formatExactRationalOrSurd(nr.re);
      exactText = ex ? ex.text : decText;
      exactHtml = ex ? ex.html : decText;
    } else {
      exactText = formatComplexExactOrDec(nr.re, nr.im);
      exactHtml = exactText;
    }
    roots.push({
      re: nr.re,
      im: nr.im,
      exactText: exactText,
      exactHtml: exactHtml,
      decText: decText
    });
  }

  return {
    ok: true,
    roots: roots,
    vertex: vertex,
    error: null
  };
}

function polishCubicRealRoot(a, b, c, d, x0) {
  var x = x0;
  for (var i = 0; i < 4; i += 1) {
    var fx = ((a * x + b) * x + c) * x + d;
    var dfx = (3 * a * x + 2 * b) * x + c;
    if (Math.abs(dfx) < 1e-12) break;
    x = x - fx / dfx;
  }
  return cleanNearZero(x);
}

export function solveCubic(a, b, c, d) {
  if (
    typeof a !== 'number' || !Number.isFinite(a) ||
    typeof b !== 'number' || !Number.isFinite(b) ||
    typeof c !== 'number' || !Number.isFinite(c) ||
    typeof d !== 'number' || !Number.isFinite(d) ||
    Math.abs(a) < 1e-15
  ) {
    return { ok: false, roots: [], error: 'Math ERROR' };
  }

  var b1 = b / a;
  var c1 = c / a;
  var d1 = d / a;
  var shift = -b1 / 3;
  var p = c1 - (b1 * b1) / 3;
  var q = (2 * b1 * b1 * b1) / 27 - (b1 * c1) / 3 + d1;
  var D = (q * q) / 4 + (p * p * p) / 27;
  var discScale = Math.max((q * q) / 4, Math.abs((p * p * p) / 27));
  var epsP = 1e-12 * Math.max(Math.abs(c1), (b1 * b1) / 3);
  var epsQ = 1e-12 * Math.max(Math.abs(d1), Math.abs(b1 * c1) / 3, (2 * Math.abs(b1 * b1 * b1)) / 27);
  var rawRoots = [];

  if (Math.abs(p) <= epsP && Math.abs(q) <= epsQ) {
    var xTriple = cleanNearZero(shift);
    rawRoots.push({ re: xTriple, im: 0 }, { re: xTriple, im: 0 }, { re: xTriple, im: 0 });
  } else if (Math.abs(p) > epsP && Math.abs(D) <= 1e-12 * discScale) {
    var tSingle = (3 * q) / p;
    var tDouble = (-3 * q) / (2 * p);
    var xs = polishCubicRealRoot(a, b, c, d, tSingle + shift);
    var xd = polishCubicRealRoot(a, b, c, d, tDouble + shift);
    rawRoots.push({ re: xs, im: 0 }, { re: xd, im: 0 }, { re: xd, im: 0 });
    rawRoots.sort(function (u, v) { return u.re - v.re; });
  } else if (D < 0 && Math.abs(p) > epsP) {
    // Vieta trigonometric method for 3 distinct real roots (zero imaginary noise)
    var r = 2 * Math.sqrt(-p / 3);
    var cosArg = (-q / 2) / Math.sqrt((-p * p * p) / 27);
    if (cosArg > 1) cosArg = 1;
    if (cosArg < -1) cosArg = -1;
    var phi = Math.acos(cosArg);
    for (var k = 0; k < 3; k += 1) {
      var tk = r * Math.cos((phi + 2 * Math.PI * k) / 3);
      var xk = polishCubicRealRoot(a, b, c, d, tk + shift);
      rawRoots.push({ re: xk, im: 0 });
    }
    rawRoots.sort(function (u, v) { return u.re - v.re; });
  } else {
    var sqrtD = Math.sqrt(D);
    var u = Math.cbrt(-q / 2 + sqrtD);
    var v = Math.cbrt(-q / 2 - sqrtD);
    var xReal = polishCubicRealRoot(a, b, c, d, u + v + shift);
    var cRe = cleanNearZero(-0.5 * (u + v) + shift);
    var cIm = cleanNearZero((Math.sqrt(3) / 2) * Math.abs(u - v));
    rawRoots.push({ re: xReal, im: 0 });
    rawRoots.push({ re: cRe, im: cIm });
    rawRoots.push({ re: cRe, im: -cIm });
  }

  var roots = [];
  for (var j = 0; j < rawRoots.length; j += 1) {
    var rr = rawRoots[j];
    var re = cleanNearZero(rr.re);
    var im = cleanNearZero(rr.im);
    var decText = formatComplexDecimal(re, im);
    var exactText = im === 0 ? formatScalarExactOrDec(re) : formatComplexExactOrDec(re, im);
    roots.push({
      re: re,
      im: im,
      exactText: exactText,
      decText: decText
    });
  }

  return { ok: true, roots: roots, error: null };
}

function validateMatrix(mat) {
  if (!Array.isArray(mat) || mat.length < 1 || mat.length > 3) return { error: 'Dimension ERROR' };
  var cols = null;
  var copy = [];
  for (var r = 0; r < mat.length; r += 1) {
    if (!Array.isArray(mat[r]) || mat[r].length < 1 || mat[r].length > 3) {
      return { error: 'Dimension ERROR' };
    }
    if (cols === null) cols = mat[r].length;
    else if (mat[r].length !== cols) return { error: 'Dimension ERROR' };
    var row = [];
    for (var c = 0; c < cols; c += 1) {
      var v = mat[r][c];
      if (typeof v !== 'number' || !Number.isFinite(v)) return { error: 'Math ERROR' };
      row.push(v);
    }
    copy.push(row);
  }
  return { rows: mat.length, cols: cols, data: copy };
}

function detSquare(M) {
  var n = M.length;
  if (n === 1) return M[0][0];
  if (n === 2) return M[0][0] * M[1][1] - M[0][1] * M[1][0];
  return (
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
  );
}

export function matrixOp(op, matA, matB) {
  var vA = validateMatrix(matA);
  if (vA.error) return { ok: false, error: vA.error };
  var A = vA.data;
  var rA = vA.rows;
  var cA = vA.cols;

  if (op === 'trn') {
    var trn = [];
    for (var c = 0; c < cA; c += 1) {
      var tRow = [];
      for (var r = 0; r < rA; r += 1) {
        tRow.push(cleanNearZero(A[r][c]));
      }
      trn.push(tRow);
    }
    return { ok: true, matrix: trn, error: null };
  }

  if (op === 'det') {
    if (rA !== cA) return { ok: false, error: 'Dimension ERROR' };
    var d = cleanNearZero(detSquare(A));
    return { ok: true, scalar: d, scalarExact: formatScalarExactOrDec(d), error: null };
  }

  if (op === 'inv') {
    if (rA !== cA) return { ok: false, error: 'Dimension ERROR' };
    var det = detSquare(A);
    if (Math.abs(det) < 1e-12) return { ok: false, error: 'Math ERROR' };
    var inv;
    if (rA === 1) {
      inv = [[cleanNearZero(1 / det)]];
    } else if (rA === 2) {
      inv = [
        [cleanNearZero(A[1][1] / det), cleanNearZero(-A[0][1] / det)],
        [cleanNearZero(-A[1][0] / det), cleanNearZero(A[0][0] / det)]
      ];
    } else {
      inv = [
        [
          cleanNearZero((A[1][1] * A[2][2] - A[1][2] * A[2][1]) / det),
          cleanNearZero((A[0][2] * A[2][1] - A[0][1] * A[2][2]) / det),
          cleanNearZero((A[0][1] * A[1][2] - A[0][2] * A[1][1]) / det)
        ],
        [
          cleanNearZero((A[1][2] * A[2][0] - A[1][0] * A[2][2]) / det),
          cleanNearZero((A[0][0] * A[2][2] - A[0][2] * A[2][0]) / det),
          cleanNearZero((A[0][2] * A[1][0] - A[0][0] * A[1][2]) / det)
        ],
        [
          cleanNearZero((A[1][0] * A[2][1] - A[1][1] * A[2][0]) / det),
          cleanNearZero((A[0][1] * A[2][0] - A[0][0] * A[2][1]) / det),
          cleanNearZero((A[0][0] * A[1][1] - A[0][1] * A[1][0]) / det)
        ]
      ];
    }
    return { ok: true, matrix: inv, error: null };
  }

  if (op === 'add' || op === 'sub' || op === 'mul') {
    var vB = validateMatrix(matB);
    if (vB.error) return { ok: false, error: vB.error };
    var B = vB.data;
    var rB = vB.rows;
    var cB = vB.cols;

    if (op === 'add' || op === 'sub') {
      if (rA !== rB || cA !== cB) return { ok: false, error: 'Dimension ERROR' };
      var sign = op === 'add' ? 1 : -1;
      var out = [];
      for (var i = 0; i < rA; i += 1) {
        var row = [];
        for (var j = 0; j < cA; j += 1) {
          row.push(cleanNearZero(A[i][j] + sign * B[i][j]));
        }
        out.push(row);
      }
      return { ok: true, matrix: out, error: null };
    }

    if (cA !== rB) return { ok: false, error: 'Dimension ERROR' };
    var prod = [];
    for (var r1 = 0; r1 < rA; r1 += 1) {
      var pRow = [];
      for (var c2 = 0; c2 < cB; c2 += 1) {
        var sum = 0;
        for (var k = 0; k < cA; k += 1) {
          sum += A[r1][k] * B[k][c2];
        }
        pRow.push(cleanNearZero(sum));
      }
      prod.push(pRow);
    }
    return { ok: true, matrix: prod, error: null };
  }

  return { ok: false, error: 'Syntax ERROR' };
}

function validateVector(vec) {
  if (!Array.isArray(vec) || (vec.length !== 2 && vec.length !== 3)) {
    return { error: 'Dimension ERROR' };
  }
  var copy = [];
  for (var i = 0; i < vec.length; i += 1) {
    if (typeof vec[i] !== 'number' || !Number.isFinite(vec[i])) {
      return { error: 'Math ERROR' };
    }
    copy.push(vec[i]);
  }
  return { data: copy };
}

export function vectorOp(op, vctA, vctB) {
  var vA = validateVector(vctA);
  if (vA.error) return { ok: false, error: vA.error };
  var a = vA.data;

  if (op === 'abs') {
    var sumSq = 0;
    for (var i = 0; i < a.length; i += 1) sumSq += a[i] * a[i];
    var mag = cleanNearZero(Math.sqrt(sumSq));
    return { ok: true, scalar: mag, scalarExact: formatScalarExactOrDec(mag), error: null };
  }

  if (op === 'add' || op === 'sub' || op === 'dot' || op === 'cross') {
    var vB = validateVector(vctB);
    if (vB.error) return { ok: false, error: vB.error };
    var b = vB.data;
    if (a.length !== b.length) return { ok: false, error: 'Dimension ERROR' };

    if (op === 'add' || op === 'sub') {
      var sign = op === 'add' ? 1 : -1;
      var out = [];
      for (var j = 0; j < a.length; j += 1) {
        out.push(cleanNearZero(a[j] + sign * b[j]));
      }
      return { ok: true, vector: out, error: null };
    }

    if (op === 'dot') {
      var dot = 0;
      for (var k = 0; k < a.length; k += 1) dot += a[k] * b[k];
      dot = cleanNearZero(dot);
      return { ok: true, scalar: dot, scalarExact: formatScalarExactOrDec(dot), error: null };
    }

    if (a.length !== 3) return { ok: false, error: 'Dimension ERROR' };
    var cross = [
      cleanNearZero(a[1] * b[2] - a[2] * b[1]),
      cleanNearZero(a[2] * b[0] - a[0] * b[2]),
      cleanNearZero(a[0] * b[1] - a[1] * b[0])
    ];
    return { ok: true, vector: cross, error: null };
  }

  return { ok: false, error: 'Syntax ERROR' };
}

export function buildFunctionTable(exprStr, start, end, step, opts) {
  var s = Number(start);
  var e = Number(end);
  var h = Number(step);
  if (!Number.isFinite(s) || !Number.isFinite(e) || !Number.isFinite(h) || h === 0) {
    return { ok: false, rows: [], error: 'Range ERROR' };
  }
  if ((e - s) * h < 0) {
    return { ok: false, rows: [], error: 'Range ERROR' };
  }

  var rawCount = Math.floor((e - s) / h + 1e-9) + 1;
  if (!Number.isFinite(rawCount) || rawCount < 1 || rawCount > 61) {
    return { ok: false, rows: [], error: 'Range ERROR' };
  }

  var compiled = compileProbe(exprStr, opts);
  if (compiled.error) {
    return { ok: false, rows: [], error: compiled.error };
  }
  var f = compiled.fn;
  var rows = [];

  for (var i = 0; i < rawCount; i += 1) {
    var rawX = s + i * h;
    var x = Number(rawX.toPrecision(12));
    if (Math.abs(x) < 1e-12 * Math.max(1, Math.abs(h))) x = 0;
    if (i === rawCount - 1 && Math.abs(x - e) <= 1e-9 * Math.abs(h)) {
      x = cleanNearZero(e);
    }
    try {
      var y = f(x);
      if (typeof y === 'number' && Number.isFinite(y)) {
        rows.push({ x: x, y: cleanNearZero(y) });
      } else {
        rows.push({ x: x, y: null, error: 'Math ERROR' });
      }
    } catch (err) {
      if (err && err.name === 'CalcError' && err.errorType === 'Syntax ERROR') {
        return { ok: false, rows: [], error: 'Syntax ERROR' };
      }
      rows.push({ x: x, y: null, error: 'Math ERROR' });
    }
  }

  return { ok: true, rows: rows, error: null };
}

function tokenizeAlgebraicObjectExpr(rawExpr, kind) {
  var s = normalizeExprString(rawExpr);
  var tokens = [];
  var i = 0;
  var objNames = kind === 'matrix'
    ? ['MatAns', 'MatA', 'MatB', 'MatC']
    : ['VctAns', 'VctA', 'VctB', 'VctC'];
  var fnNames = kind === 'matrix' ? ['det', 'Trn'] : ['abs'];

  while (i < s.length) {
    var ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      i += 1;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      var start = i;
      var dots = 0;
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.')) {
        if (s[i] === '.') dots += 1;
        if (dots > 1) throw new CalcError('Syntax ERROR');
        i += 1;
      }
      var numStr = s.slice(start, i);
      if (numStr === '.') throw new CalcError('Syntax ERROR');
      var num = Number(numStr);
      if (!Number.isFinite(num)) throw new CalcError('Math ERROR');
      tokens.push({ type: 'num', value: num });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '(' || ch === ')' || ch === '^') {
      tokens.push({ type: ch });
      i += 1;
      continue;
    }
    if (kind === 'vector' && s.slice(i, i + 3) === 'Dot') {
      tokens.push({ type: 'dot' });
      i += 3;
      continue;
    }
    var matchedObj = null;
    for (var oi = 0; oi < objNames.length; oi += 1) {
      var onm = objNames[oi];
      if (s.slice(i, i + onm.length) === onm) {
        matchedObj = onm;
        break;
      }
    }
    if (matchedObj) {
      tokens.push({ type: 'obj', name: matchedObj });
      i += matchedObj.length;
      continue;
    }
    var matchedFn = null;
    for (var fi = 0; fi < fnNames.length; fi += 1) {
      var fnm = fnNames[fi];
      if (s.slice(i, i + fnm.length) === fnm) {
        matchedFn = fnm;
        break;
      }
    }
    if (matchedFn) {
      tokens.push({ type: 'fn', name: matchedFn });
      i += matchedFn.length;
      continue;
    }
    throw new CalcError('Syntax ERROR');
  }
  return tokens;
}

function evalAlgebraicObjectExpr(rawExpr, kind, resolverFn) {
  var tokens;
  try {
    tokens = tokenizeAlgebraicObjectExpr(rawExpr, kind);
  } catch (err) {
    return { ok: false, error: (err && err.errorType) || 'Syntax ERROR' };
  }
  if (tokens.length === 0) return { ok: false, error: 'Syntax ERROR' };
  var pos = 0;
  function peek() { return pos < tokens.length ? tokens[pos] : null; }
  function next() { var t = peek(); pos += 1; return t; }

  function scaleMatrix(mat, k) {
    var out = [];
    for (var r = 0; r < mat.length; r += 1) {
      var row = [];
      for (var c = 0; c < mat[r].length; c += 1) {
        row.push(cleanNearZero(mat[r][c] * k));
      }
      out.push(row);
    }
    return { kind: 'matrix', data: out };
  }

  function scaleVector(vec, k) {
    var out = [];
    for (var i = 0; i < vec.length; i += 1) {
      out.push(cleanNearZero(vec[i] * k));
    }
    return { kind: 'vector', data: out };
  }

  function parsePrimary() {
    var t = peek();
    if (!t) throw new CalcError('Syntax ERROR');
    if (t.type === 'num') {
      next();
      return { kind: 'scalar', value: t.value };
    }
    if (t.type === 'obj') {
      next();
      var raw = typeof resolverFn === 'function' ? resolverFn(t.name) : null;
      if (!raw) throw new CalcError('Syntax ERROR');
      if (kind === 'matrix') {
        var vm = validateMatrix(raw);
        if (vm.error) throw new CalcError(vm.error);
        return { kind: 'matrix', data: vm.data };
      }
      var vv = validateVector(raw);
      if (vv.error) throw new CalcError(vv.error);
      return { kind: 'vector', data: vv.data };
    }
    if (t.type === 'fn') {
      next();
      var openP = next();
      if (!openP || openP.type !== '(') throw new CalcError('Syntax ERROR');
      var inner = parseAddSub();
      var closeP = peek();
      if (closeP && closeP.type === ')') next();
      if (kind === 'matrix') {
        if (inner.kind !== 'matrix') throw new CalcError('Syntax ERROR');
        var mRes = matrixOp(t.name === 'det' ? 'det' : 'trn', inner.data);
        if (!mRes.ok) throw new CalcError(mRes.error);
        if (typeof mRes.scalar === 'number') return { kind: 'scalar', value: mRes.scalar };
        return { kind: 'matrix', data: mRes.matrix };
      }
      if (inner.kind !== 'vector') throw new CalcError('Syntax ERROR');
      var vRes = vectorOp('abs', inner.data);
      if (!vRes.ok) throw new CalcError(vRes.error);
      return { kind: 'scalar', value: vRes.scalar };
    }
    if (t.type === '(') {
      next();
      var val = parseAddSub();
      var cl = peek();
      if (!cl || cl.type !== ')') throw new CalcError('Syntax ERROR');
      next();
      return val;
    }
    throw new CalcError('Syntax ERROR');
  }

  function parsePostfix() {
    var val = parsePrimary();
    while (peek() && peek().type === '^') {
      next();
      var neg = false;
      if (peek() && peek().type === '-') {
        neg = true;
        next();
      }
      var expTok = next();
      if (!expTok || expTok.type !== 'num') throw new CalcError('Syntax ERROR');
      var expVal = neg ? -expTok.value : expTok.value;
      if (val.kind === 'scalar') {
        var p = Math.pow(val.value, expVal);
        if (!Number.isFinite(p)) throw new CalcError('Math ERROR');
        val = { kind: 'scalar', value: cleanNearZero(p) };
      } else if (val.kind === 'matrix' && expVal === -1) {
        var invRes = matrixOp('inv', val.data);
        if (!invRes.ok) throw new CalcError(invRes.error);
        val = { kind: 'matrix', data: invRes.matrix };
      } else {
        throw new CalcError('Syntax ERROR');
      }
    }
    return val;
  }

  function parseUnary() {
    var t = peek();
    if (t && (t.type === '+' || t.type === '-')) {
      next();
      var v = parseUnary();
      if (t.type === '+') return v;
      if (v.kind === 'scalar') return { kind: 'scalar', value: cleanNearZero(-v.value) };
      if (v.kind === 'matrix') return scaleMatrix(v.data, -1);
      return scaleVector(v.data, -1);
    }
    return parsePostfix();
  }

  function startsImplicitMul(t) {
    return Boolean(t && (t.type === 'obj' || t.type === 'fn' || t.type === '('));
  }

  function parseMul() {
    var left = parseUnary();
    while (true) {
      var t = peek();
      var opType = null;
      if (t && (t.type === '*' || t.type === '/' || t.type === 'dot')) {
        opType = t.type;
        next();
      } else if (startsImplicitMul(t)) {
        opType = '*';
      } else {
        break;
      }
      var right = parseUnary();

      if (opType === '/') {
        if (right.kind !== 'scalar' || right.value === 0) {
          throw new CalcError(right.kind === 'scalar' ? 'Math ERROR' : 'Syntax ERROR');
        }
        if (left.kind === 'scalar') left = { kind: 'scalar', value: cleanNearZero(left.value / right.value) };
        else if (left.kind === 'matrix') left = scaleMatrix(left.data, 1 / right.value);
        else left = scaleVector(left.data, 1 / right.value);
        continue;
      }

      if (opType === 'dot') {
        if (left.kind !== 'vector' || right.kind !== 'vector') throw new CalcError('Syntax ERROR');
        var dotR = vectorOp('dot', left.data, right.data);
        if (!dotR.ok) throw new CalcError(dotR.error);
        left = { kind: 'scalar', value: dotR.scalar };
        continue;
      }

      // '*'
      if (left.kind === 'scalar' && right.kind === 'scalar') {
        left = { kind: 'scalar', value: cleanNearZero(left.value * right.value) };
      } else if (left.kind === 'scalar' && right.kind === 'matrix') {
        left = scaleMatrix(right.data, left.value);
      } else if (left.kind === 'matrix' && right.kind === 'scalar') {
        left = scaleMatrix(left.data, right.value);
      } else if (left.kind === 'scalar' && right.kind === 'vector') {
        left = scaleVector(right.data, left.value);
      } else if (left.kind === 'vector' && right.kind === 'scalar') {
        left = scaleVector(left.data, right.value);
      } else if (left.kind === 'matrix' && right.kind === 'matrix') {
        var mulR = matrixOp('mul', left.data, right.data);
        if (!mulR.ok) throw new CalcError(mulR.error);
        left = { kind: 'matrix', data: mulR.matrix };
      } else if (left.kind === 'vector' && right.kind === 'vector') {
        var crossR = vectorOp('cross', left.data, right.data);
        if (!crossR.ok) throw new CalcError(crossR.error);
        left = { kind: 'vector', data: crossR.vector };
      } else {
        throw new CalcError('Syntax ERROR');
      }
    }
    return left;
  }

  function parseAddSub() {
    var left = parseMul();
    while (peek() && (peek().type === '+' || peek().type === '-')) {
      var op = next().type;
      var right = parseMul();
      if (left.kind === 'scalar' && right.kind === 'scalar') {
        var sv = op === '+' ? left.value + right.value : left.value - right.value;
        left = { kind: 'scalar', value: cleanNearZero(sv) };
      } else if (left.kind === 'matrix' && right.kind === 'matrix') {
        var mr = matrixOp(op === '+' ? 'add' : 'sub', left.data, right.data);
        if (!mr.ok) throw new CalcError(mr.error);
        left = { kind: 'matrix', data: mr.matrix };
      } else if (left.kind === 'vector' && right.kind === 'vector') {
        var vr = vectorOp(op === '+' ? 'add' : 'sub', left.data, right.data);
        if (!vr.ok) throw new CalcError(vr.error);
        left = { kind: 'vector', data: vr.vector };
      } else {
        throw new CalcError('Syntax ERROR');
      }
    }
    return left;
  }

  try {
    var finalVal = parseAddSub();
    if (pos < tokens.length) throw new CalcError('Syntax ERROR');
    if (finalVal.kind === 'scalar') {
      var sc = cleanNearZero(finalVal.value);
      return { ok: true, scalar: sc, scalarExact: formatScalarExactOrDec(sc), error: null };
    }
    if (finalVal.kind === 'matrix') {
      return { ok: true, matrix: finalVal.data, error: null };
    }
    return { ok: true, vector: finalVal.data, error: null };
  } catch (err2) {
    return { ok: false, error: (err2 && err2.errorType) || 'Syntax ERROR' };
  }
}

export function evaluateMatrixExpression(rawExpr, resolverFn) {
  return evalAlgebraicObjectExpr(rawExpr, 'matrix', resolverFn);
}

export function evaluateVectorExpression(rawExpr, resolverFn) {
  return evalAlgebraicObjectExpr(rawExpr, 'vector', resolverFn);
}
