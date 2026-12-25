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

function matchKeywordAt(str, pos) {
  for (var i = 0; i < KEYWORDS.length; i += 1) {
    var kw = KEYWORDS[i];
    if (str.slice(pos, pos + kw.length) === kw) {
      return kw;
    }
  }
  return null;
}

export function tokenize(rawExpr) {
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

    if (isAlphaChar(ch)) {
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
    result.type === 'table'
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
