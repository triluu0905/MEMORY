import { fmt } from '../core/util';
import { ATOM } from '../core/constants';
/* ---------- CALC ---------- */
/** A unit family: label, factor of each unit to the base unit, and the base unit. */
type Dim = { n: string; u: Record<string, number>; b: string };
type Frac = { n: number; d: number };
var DIM: Record<string, Dim> = {
  mass: { n: 'Khối lượng', u: { kg: 1000, g: 1, mg: 1e-3, µg: 1e-6 }, b: 'g' },
  vol: {
    n: 'Thể tích',
    u: { L: 1, mL: 1e-3, µL: 1e-6, 'm³': 1000, 'dm³': 1, 'cm³': 1e-3 },
    b: 'L',
  },
  amt: { n: 'Lượng chất', u: { mol: 1, mmol: 1e-3, µmol: 1e-6, kmol: 1000 }, b: 'mol' },
  conc: { n: 'Nồng độ mol', u: { M: 1, mM: 1e-3, µM: 1e-6, nM: 1e-9, 'mol/m³': 1e-3 }, b: 'M' },
  mconc: {
    n: 'Nồng độ khối lượng',
    u: { 'g/L': 1, 'mg/mL': 1, 'mg/L': 1e-3, 'µg/mL': 1e-3, 'ppm (mg/L)': 1e-3 },
    b: 'g/L',
  },
  mm: { n: 'Khối lượng mol', u: { 'g/mol': 1, 'kg/mol': 1000 }, b: 'g/mol' },
  pres: {
    n: 'Áp suất',
    u: {
      atm: 1,
      kPa: 1 / 101.325,
      Pa: 1 / 101325,
      bar: 1 / 1.01325,
      mmHg: 1 / 760,
      psi: 1 / 14.6959,
    },
    b: 'atm',
  },
  temp: { n: 'Nhiệt độ', u: { K: 1, '°C': 1, '°F': 1 }, b: 'K' },
  dens: {
    n: 'Khối lượng riêng',
    u: { 'g/mL': 1, 'g/cm³': 1, 'kg/L': 1, 'kg/m³': 1e-3 },
    b: 'g/mL',
  },
  en: {
    n: 'Năng lượng',
    u: { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, eV: 1.602176634e-19 },
    b: 'J',
  },
  pct: { n: 'Phần trăm', u: { '%': 1 }, b: '%' },
  none: { n: '', u: { '': 1 }, b: '' },
};
function toB(v: number, d: string, u: string) {
  if (d === 'temp') return u === '°C' ? v + 273.15 : u === '°F' ? ((v - 32) * 5) / 9 + 273.15 : v;
  return v * DIM[d].u[u];
}
function frB(v: number, d: string, u: string) {
  if (d === 'temp') return u === '°C' ? v - 273.15 : u === '°F' ? ((v - 273.15) * 9) / 5 + 32 : v;
  return v / DIM[d].u[u];
}
function sci(v: number | null | undefined) {
  if (v == null || !isFinite(v)) return '—';
  var a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    var e = Math.floor(Math.log10(a)),
      m = v / Math.pow(10, e);
    return fmt(m, 3) + '×10<sup>' + e + '</sup>';
  }
  return fmt(v, a >= 100 ? 2 : a >= 1 ? 4 : 5);
}
function sciT(v: number | null | undefined) {
  return sci(v).replace(/<sup>/, '^').replace('</sup>', '');
}
var R_ = 0.082057366;

/* equation balancing */
function gcd(a: number, b: number) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    var t = b;
    b = a % b;
    a = t;
  }
  return a;
}
function Fr(n: number, d = 1): Frac {
  d = d || 1;
  if (d < 0) {
    n = -n;
    d = -d;
  }
  var g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
}
function fsub(a: Frac, b: Frac) {
  return Fr(a.n * b.d - b.n * a.d, a.d * b.d);
}
function fmul(a: Frac, b: Frac) {
  return Fr(a.n * b.n, a.d * b.d);
}
function fdiv(a: Frac, b: Frac) {
  return Fr(a.n * b.d, a.d * b.n);
}
function balance(eq: string) {
  var sides = eq.replace(/\s+/g, '').split(/=|→|->|⟶|⇌|<=>/);
  if (sides.length !== 2 || !sides[0] || !sides[1]) throw 'Dùng dấu → hoặc = để ngăn cách hai vế.';
  var L = sides[0].split('+').filter(Boolean),
    Rr = sides[1].split('+').filter(Boolean),
    sp = L.concat(Rr),
    comp = sp.map(function (s) {
      var c = parseF(s.replace(/^\d+/, '').replace(/\^?\d*[+-]$/, ''));
      return c;
    }),
    els: string[] = [];
  comp.forEach(function (c) {
    Object.keys(c).forEach(function (e) {
      if (els.indexOf(e) < 0) els.push(e);
    });
  });
  var M = els.map(function (e) {
      return sp.map(function (s, j) {
        var v = comp[j][e] || 0;
        return Fr(j < L.length ? v : -v);
      });
    }),
    rows = M.length,
    cols = sp.length,
    piv = [],
    r = 0;
  for (var c = 0; c < cols && r < rows; c++) {
    var p = -1;
    for (var i = r; i < rows; i++)
      if (M[i][c].n !== 0) {
        p = i;
        break;
      }
    if (p < 0) continue;
    var tmp = M[r];
    M[r] = M[p];
    M[p] = tmp;
    var pv = M[r][c];
    for (var j = 0; j < cols; j++) M[r][j] = fdiv(M[r][j], pv);
    for (i = 0; i < rows; i++)
      if (i !== r && M[i][c].n !== 0) {
        var f = M[i][c];
        for (j = 0; j < cols; j++) M[i][j] = fsub(M[i][j], fmul(f, M[r][j]));
      }
    piv.push(c);
    r++;
  }
  var free = [];
  for (c = 0; c < cols; c++) if (piv.indexOf(c) < 0) free.push(c);
  if (free.length === 0)
    throw 'Phương trình không thể cân bằng (kiểm tra lại chất tham gia/sản phẩm).';
  if (free.length > 1)
    throw 'Phương trình có nhiều cách cân bằng độc lập, hãy tách thành các phản ứng riêng.';
  var fc = free[0],
    x = new Array(cols);
  x[fc] = Fr(1);
  piv.forEach(function (c, i) {
    x[c] = Fr(-M[i][fc].n, M[i][fc].d);
  });
  var l = x.reduce(function (a, f) {
      return (a * f.d) / gcd(a, f.d);
    }, 1),
    co = x.map(function (f) {
      return (f.n * l) / f.d;
    });
  if (
    co.every(function (v) {
      return v <= 0;
    })
  )
    co = co.map(function (v) {
      return -v;
    });
  if (
    co.some(function (v) {
      return v <= 0;
    })
  )
    throw 'Không tìm được bộ hệ số dương.';
  var g = co.reduce(gcd);
  co = co.map(function (v) {
    return v / g;
  });
  return { L: L, R: Rr, co: co, els: els, comp: comp };
}

function parseF(f: string) {
  f = f.replace(/\s/g, '').replace(/[·*•.]/g, '·');
  var parts = f.split('·'),
    tot: Record<string, number> = {};
  parts.forEach(function (part) {
    if (!part) return;
    var m = /^(\d+)(.*)$/.exec(part),
      mult = 1;
    if (m) {
      mult = +m[1];
      part = m[2];
    }
    var c = parseG(part);
    Object.keys(c).forEach(function (k) {
      tot[k] = (tot[k] || 0) + c[k] * mult;
    });
  });
  return tot;
}
function parseG(s: string) {
  var i = 0,
    stack: Record<string, number>[] = [{}];
  var sub: Record<string, number> = {
    '₀': 0,
    '₁': 1,
    '₂': 2,
    '₃': 3,
    '₄': 4,
    '₅': 5,
    '₆': 6,
    '₇': 7,
    '₈': 8,
    '₉': 9,
  };
  s = s.replace(/[₀-₉]/g, function (c) {
    return String(sub[c]);
  });
  function n() {
    var m = /^\d+/.exec(s.slice(i));
    if (m) {
      i += m[0].length;
      return +m[0];
    }
    return 1;
  }
  while (i < s.length) {
    var ch = s[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i++;
    } else if (ch === ')' || ch === ']') {
      i++;
      var k = n(),
        top = stack.pop()!,
        t = stack[stack.length - 1];
      if (!t) throw 0;
      Object.keys(top).forEach(function (e) {
        t[e] = (t[e] || 0) + top[e] * k;
      });
    } else {
      var m = /^[A-Z][a-z]?/.exec(s.slice(i));
      if (!m) throw 0;
      i += m[0].length;
      if (!ATOM[m[0]]) throw m[0];
      var c = n(),
        t2 = stack[stack.length - 1];
      t2[m[0]] = (t2[m[0]] || 0) + c;
    }
  }
  if (stack.length !== 1) throw 0;
  return stack[0];
}

export { DIM, toB, frB, sci, sciT, R_, balance, parseF };
