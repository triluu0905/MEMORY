import { coord } from '../../ui/number';
import { ENG, PAL, TPL } from './chart-engine';
import { esc, fmt, num, uid } from '../core/util';
import { S } from '../core/state';
import { unrecorded } from '../core/feedback';
import type { Chart, PlotOut } from './chart-types';
function E(ch: Chart) {
  return ENG[TPL[ch.tpl].eng];
}
function defSet(tpl: string) {
  return {
    title: '',
    sub: '',
    xl: '',
    yl: '',
    xmin: '',
    xmax: '',
    ymin: '',
    ymax: '',
    grid: true,
    legend: true,
    eq: true,
    err: true,
    lab: true,
    ms: 6,
    lw: 2,
    type: 'scatter',
    trend: tpl === 'xy' ? 'linear' : 'none',
    fit: 'linear',
    view: 'lin',
    colors: PAL.slice(),
    font: 13,
    marker: 'circle',
  };
}
function newChart(tpl: string, pid: string | null = null) {
  var t = TPL[tpl],
    e = ENG[t.eng],
    ch = {
      id: uid(),
      tpl: tpl,
      name: t.name,
      project: pid || null,
      params: e.pseed ? e.pseed(tpl) : {},
      data: e.seed(tpl),
      set: defSet(tpl),
      updated: Date.now(),
    };
  return ch;
}
function charts() {
  if (!S.charts) {
    var a = newChart('tpc'),
      b = newChart('dpph'),
      c = newChart('k1');
    var p2 = S.projects[1];
    a.project = p2 && p2.id;
    b.project = p2 && p2.id;
    b.name = 'DPPH – cao chiết curcumin';
    a.name = 'TPC – cao chiết nghệ';
    c.name = 'Phân hủy H₂O₂ – bậc 1';
    unrecorded(() => (S.charts = [a, b, c]));
  }
  return S.charts;
}
function findC(id: string | null | undefined) {
  return charts().find(function (c) {
    return c.id === id;
  });
}

/* --- SVG plot renderer --- */
function nice(lo: number, hi: number, n: number) {
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  var sp = hi - lo,
    st = Math.pow(10, Math.floor(Math.log10(sp / n))),
    er = (n / sp) * st;
  if (er <= 0.15) st *= 10;
  else if (er <= 0.35) st *= 5;
  else if (er <= 0.75) st *= 2;
  return { lo: Math.floor(lo / st + 1e-9) * st, hi: Math.ceil(hi / st - 1e-9) * st, st: st };
}
function mk(m: string, x: number, y: number, r: number, c: string, fill: string) {
  if (m === 'square')
    return (
      '<rect x="' +
      (x - r) +
      '" y="' +
      (y - r) +
      '" width="' +
      2 * r +
      '" height="' +
      2 * r +
      '" fill="' +
      fill +
      '" stroke="' +
      c +
      '" stroke-width="2"/>'
    );
  if (m === 'diamond')
    return (
      '<path d="M' +
      x +
      ' ' +
      (y - r * 1.3) +
      'L' +
      (x + r * 1.3) +
      ' ' +
      y +
      'L' +
      x +
      ' ' +
      (y + r * 1.3) +
      'L' +
      (x - r * 1.3) +
      ' ' +
      y +
      'Z" fill="' +
      fill +
      '" stroke="' +
      c +
      '" stroke-width="2"/>'
    );
  if (m === 'triangle')
    return (
      '<path d="M' +
      x +
      ' ' +
      (y - r * 1.3) +
      'L' +
      (x + r * 1.2) +
      ' ' +
      (y + r * 0.9) +
      'L' +
      (x - r * 1.2) +
      ' ' +
      (y + r * 0.9) +
      'Z" fill="' +
      fill +
      '" stroke="' +
      c +
      '" stroke-width="2"/>'
    );
  return (
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" fill="' +
    fill +
    '" stroke="' +
    c +
    '" stroke-width="2"/>'
  );
}
function plotSVG(ch: Chart, o: PlotOut, W: number, H: number, mini: boolean) {
  var s = ch.set,
    fs = mini ? 0 : +s.font || 13,
    F = 'font-family="Be Vietnam Pro, Arial, sans-serif"',
    FM = 'font-family="Be Vietnam Pro, Arial, sans-serif"';
  var title = s.title || ch.name,
    L = mini ? 8 : 62,
    R = mini ? 8 : 24,
    T = mini ? 8 : (title ? 62 : 24) + (s.sub ? 16 : 0),
    B = mini ? 8 : 58,
    pw = W - L - R,
    ph = H - T - B,
    bar = !!o.cats,
    cats = o.cats || [];
  var xs: number[] = [],
    ys: number[] = [];
  o.series.forEach(function (se) {
    se.pts.forEach(function (p) {
      xs.push(p.x);
      ys.push(p.y);
      if (s.err && p.e) {
        ys.push(p.y + p.e);
        ys.push(p.y - p.e);
      }
    });
  });
  (o.hl || []).forEach(function (h) {
    ys.push(h.y);
  });
  if (!xs.length) {
    xs = [0, 1];
    ys = [0, 1];
  }
  var x0 = Math.min.apply(null, xs),
    x1 = Math.max.apply(null, xs);
  if (bar) {
    x0 = -0.5;
    x1 = cats.length - 0.5;
    ys.push(0);
  } else {
    var pad = (x1 - x0) * 0.06 || 1;
    x0 -= pad;
    x1 += pad;
    if (Math.min.apply(null, xs) >= 0 && x0 < 0 && Math.min.apply(null, xs) < (x1 - x0) * 0.3)
      x0 = 0;
  }
  o.fits.forEach(function (f) {
    for (var i = 0; i <= 40; i++) {
      var v = f.f(x0 + ((x1 - x0) * i) / 40);
      if (isFinite(v)) ys.push(v);
    }
  });
  var y0 = Math.min.apply(null, ys),
    y1 = Math.max.apply(null, ys);
  var yp = (y1 - y0) * 0.08 || 1;
  y0 -= yp;
  y1 += yp;
  if (Math.min.apply(null, ys) >= 0 && y0 < 0) y0 = 0;
  var nx = bar ? null : nice(num(s.xmin) ?? x0, num(s.xmax) ?? x1, mini ? 3 : 6),
    ny = nice(num(s.ymin) ?? y0, num(s.ymax) ?? y1, mini ? 3 : 6);
  if (!bar) {
    x0 = num(s.xmin) ?? nx!.lo;
    x1 = num(s.xmax) ?? nx!.hi;
  }
  y0 = num(s.ymin) ?? ny.lo;
  y1 = num(s.ymax) ?? ny.hi;
  if (x1 <= x0) x1 = x0 + 1;
  if (y1 <= y0) y1 = y0 + 1;
  var X = function (v: number) {
      return L + ((v - x0) / (x1 - x0)) * pw;
    },
    Y = function (v: number) {
      return T + (1 - (v - y0) / (y1 - y0)) * ph;
    },
    cid = 'cp' + ch.id + (mini ? 'm' : '');
  var g =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" width="' +
    W +
    '" height="' +
    H +
    '"><rect width="' +
    W +
    '" height="' +
    H +
    '" fill="#fff"/><defs><clipPath id="' +
    esc(cid) +
    '"><rect x="' +
    L +
    '" y="' +
    T +
    '" width="' +
    pw +
    '" height="' +
    ph +
    '"/></clipPath></defs>';
  if (!mini && title)
    g +=
      '<text x="' +
      L +
      '" y="30" ' +
      F +
      ' font-size="' +
      (fs + 5) +
      '" font-weight="700" fill="#13292A">' +
      esc(title) +
      '</text>';
  if (!mini && s.sub)
    g +=
      '<text x="' +
      L +
      '" y="' +
      (title ? 50 : 30) +
      '" ' +
      F +
      ' font-size="' +
      (fs - 1) +
      '" fill="#7D918C">' +
      esc(s.sub) +
      '</text>';
  if (!mini) {
    for (var v = ny.lo; v <= y1 + 1e-9; v += ny.st) {
      if (v < y0 - 1e-9) continue;
      g +=
        (s.grid
          ? '<line x1="' +
            L +
            '" x2="' +
            (L + pw) +
            '" y1="' +
            Y(v) +
            '" y2="' +
            Y(v) +
            '" stroke="#E8EFED"/>'
          : '') +
        '<text x="' +
        (L - 8) +
        '" y="' +
        (Y(v) + 4) +
        '" text-anchor="end" ' +
        FM +
        ' font-size="' +
        (fs - 2) +
        '" fill="#7D918C">' +
        fmt(v, 4) +
        '</text>';
    }
    if (bar)
      cats.forEach(function (c, i) {
        g +=
          '<text x="' +
          X(i) +
          '" y="' +
          (T + ph + 18) +
          '" text-anchor="middle" ' +
          FM +
          ' font-size="' +
          (fs - 2) +
          '" fill="#7D918C">' +
          esc(c) +
          '</text>';
      });
    else
      for (v = nx!.lo; v <= x1 + 1e-9; v += nx!.st) {
        if (v < x0 - 1e-9) continue;
        g +=
          (s.grid
            ? '<line y1="' +
              T +
              '" y2="' +
              (T + ph) +
              '" x1="' +
              X(v) +
              '" x2="' +
              X(v) +
              '" stroke="#F0F4F2"/>'
            : '') +
          '<text x="' +
          X(v) +
          '" y="' +
          (T + ph + 18) +
          '" text-anchor="middle" ' +
          FM +
          ' font-size="' +
          (fs - 2) +
          '" fill="#7D918C">' +
          fmt(v, 4) +
          '</text>';
      }
    g +=
      '<line x1="' +
      L +
      '" x2="' +
      (L + pw) +
      '" y1="' +
      (T + ph) +
      '" y2="' +
      (T + ph) +
      '" stroke="#13292A" stroke-width="1.2"/><line x1="' +
      L +
      '" x2="' +
      L +
      '" y1="' +
      T +
      '" y2="' +
      (T + ph) +
      '" stroke="#13292A" stroke-width="1.2"/>';
    g +=
      '<text x="' +
      (L + pw / 2) +
      '" y="' +
      (H - 14) +
      '" text-anchor="middle" ' +
      F +
      ' font-size="' +
      fs +
      '" font-weight="600" fill="#2E3F3D">' +
      esc(s.xl || o.xl) +
      '</text><text transform="translate(18 ' +
      (T + ph / 2) +
      ') rotate(-90)" text-anchor="middle" ' +
      F +
      ' font-size="' +
      fs +
      '" font-weight="600" fill="#2E3F3D">' +
      esc(s.yl || o.yl) +
      '</text>';
  }
  g += '<g clip-path="url(#' + cid + ')">';
  (o.hl || []).forEach(function (h) {
    g +=
      '<line x1="' +
      L +
      '" x2="' +
      (L + pw) +
      '" y1="' +
      Y(h.y) +
      '" y2="' +
      Y(h.y) +
      '" stroke="#C1654E" stroke-dasharray="4 4" stroke-width="1.2"/>' +
      (mini
        ? ''
        : '<text x="' +
          (L + pw - 6) +
          '" y="' +
          (Y(h.y) - 6) +
          '" text-anchor="end" ' +
          FM +
          ' font-size="' +
          (fs - 2) +
          '" fill="#C1654E">' +
          esc(h.lab) +
          '</text>');
  });
  var col = function (i: number, se: { ci?: number } | null = null): string {
    return s.colors[se && se.ci != null ? se.ci : i] || PAL[i % 8];
  };
  if (bar) {
    var ns = o.series.length,
      bw = Math.min(46, ((pw / cats.length) * 0.75) / ns);
    o.series.forEach(function (se, i) {
      se.pts.forEach(function (p) {
        var x = X(p.x) - (bw * ns) / 2 + i * bw;
        g +=
          '<rect x="' +
          (x + 1) +
          '" y="' +
          Math.min(Y(p.y), Y(0)) +
          '" width="' +
          (bw - 2) +
          '" height="' +
          Math.abs(Y(0) - Y(p.y)) +
          '" rx="3" fill="' +
          col(i) +
          '"/>';
      });
    });
  }
  o.fits.forEach(function (f) {
    var c = col(f.s, o.series[f.s]),
      d = '',
      pen = false;
    for (var i = 0; i <= 120; i++) {
      var xv = x0 + ((x1 - x0) * i) / 120,
        yv = f.f(xv);
      if (!isFinite(yv)) {
        pen = false;
        continue;
      }
      d += (pen ? 'L' : 'M') + coord(X(xv)) + ' ' + coord(Y(yv));
      pen = true;
    }
    g +=
      '<path d="' +
      d +
      '" fill="none" stroke="' +
      c +
      '" stroke-width="' +
      (mini ? 1.5 : +s.lw || 2) +
      '" stroke-dasharray="' +
      (mini ? '' : '7 5') +
      '" opacity=".9"/>';
  });
  if (!bar)
    o.series.forEach(function (se, i) {
      var c = col(i, se),
        pts = se.pts.slice().sort(function (a, b) {
          return a.x - b.x;
        });
      if (s.type === 'line' && ch.tpl === 'xy' && !se.noLine && pts.length > 1)
        g +=
          '<path d="' +
          pts
            .map(function (p, k) {
              return (k ? 'L' : 'M') + coord(X(p.x)) + ' ' + coord(Y(p.y));
            })
            .join('') +
          '" fill="none" stroke="' +
          c +
          '" stroke-width="' +
          (+s.lw || 2) +
          '"/>';
      pts.forEach(function (p) {
        if (s.err && p.e && !mini) {
          g +=
            '<path d="M' +
            X(p.x) +
            ' ' +
            Y(p.y - p.e) +
            'V' +
            Y(p.y + p.e) +
            'M' +
            (X(p.x) - 4) +
            ' ' +
            Y(p.y - p.e) +
            'h8M' +
            (X(p.x) - 4) +
            ' ' +
            Y(p.y + p.e) +
            'h8" stroke="' +
            c +
            '" stroke-width="1.4"/>';
        }
        g += mk(
          se.marker ||
            (ch.tpl === 'xy' ? ['circle', 'square', 'triangle', 'diamond'][i % 4] : s.marker),
          X(p.x),
          Y(p.y),
          mini ? 2.5 : +s.ms || 6,
          c,
          se.marker === 'diamond' ? c : '#fff',
        );
        if (p.lab && s.lab && !mini)
          g +=
            '<text x="' +
            (X(p.x) + 9) +
            '" y="' +
            (Y(p.y) - 9) +
            '" ' +
            F +
            ' font-size="' +
            (fs - 2) +
            '" font-weight="600" fill="' +
            c +
            '">' +
            esc(p.lab) +
            '</text>';
      });
    });
  o.ann.forEach(function (a) {
    if (mini) return;
    g +=
      '<line x1="' +
      X(a.x) +
      '" x2="' +
      X(a.x) +
      '" y1="' +
      Y(a.y) +
      '" y2="' +
      (T + ph) +
      '" stroke="#1FB5BD" stroke-dasharray="3 3"/><circle cx="' +
      X(a.x) +
      '" cy="' +
      Y(a.y) +
      '" r="5" fill="#1FB5BD"/><rect x="' +
      (X(a.x) + 8) +
      '" y="' +
      (Y(a.y) + 8) +
      '" width="' +
      (a.lab.length * 7.2 + 16) +
      '" height="24" rx="6" fill="#13292A"/><text x="' +
      (X(a.x) + 16) +
      '" y="' +
      (Y(a.y) + 24) +
      '" ' +
      FM +
      ' font-size="' +
      (fs - 2) +
      '" fill="#fff">' +
      esc(a.lab) +
      '</text>';
  });
  g += '</g>';
  if (!mini && s.eq && o.eq.length) {
    var ew =
      Math.max.apply(
        null,
        o.eq.map(function (e) {
          return e.length;
        }),
      ) *
        (fs - 2) *
        0.62 +
      20;
    g +=
      '<rect x="' +
      (L + 12) +
      '" y="' +
      (T + 10) +
      '" width="' +
      ew +
      '" height="' +
      (o.eq.length * 18 + 12) +
      '" rx="8" fill="#F4FAF7" stroke="#CFE3DC"/>' +
      o.eq
        .map(function (e, i) {
          return (
            '<text x="' +
            (L + 22) +
            '" y="' +
            (T + 28 + i * 18) +
            '" ' +
            FM +
            ' font-size="' +
            (fs - 2) +
            '" fill="#1B3F3B">' +
            esc(e) +
            '</text>'
          );
        })
        .join('');
  }
  if (!mini && s.legend) {
    var items: string[][] = o.series
      .map(function (se, i) {
        return [
          se.name,
          col(i, se),
          se.marker ||
            (ch.tpl === 'xy' ? ['circle', 'square', 'triangle', 'diamond'][i % 4] : s.marker),
          se.marker === 'diamond' ? col(i, se) : '#fff',
        ];
      })
      .concat(o.fits.length && ch.tpl !== 'xy' ? [[o.fits[0].name, col(0), 'line']] : []);
    var lw =
      Math.max.apply(
        null,
        items.map(function (it) {
          return it[0].length;
        }),
      ) *
        (fs - 2) *
        0.6 +
      40;
    g +=
      '<rect x="' +
      (L + pw - lw - 10) +
      '" y="' +
      (T + 10) +
      '" width="' +
      lw +
      '" height="' +
      (items.length * 20 + 10) +
      '" rx="8" fill="#fff" fill-opacity=".92" stroke="#DDE8E4"/>' +
      items
        .map(function (it, i) {
          var yy = T + 25 + i * 20,
            xx = L + pw - lw + 4;
          return (
            (it[2] === 'line'
              ? '<line x1="' +
                (xx - 4) +
                '" x2="' +
                (xx + 14) +
                '" y1="' +
                yy +
                '" y2="' +
                yy +
                '" stroke="' +
                it[1] +
                '" stroke-width="2" stroke-dasharray="5 3"/>'
              : mk(it[2], xx + 5, yy, 4.5, it[1], it[3])) +
            '<text x="' +
            (xx + 22) +
            '" y="' +
            (yy + 4) +
            '" ' +
            F +
            ' font-size="' +
            (fs - 2) +
            '" fill="#2E3F3D">' +
            esc(it[0]) +
            '</text>'
          );
        })
        .join('');
  }
  return g + '</svg>';
}
function chartSVG(ch: Chart, W: number, H: number, mini = false) {
  var o = E(ch).run(ch, TPL[ch.tpl]);
  return { svg: plotSVG(ch, o, W || 800, H || 500, mini), o: o };
}

export { E, defSet, newChart, charts, findC, chartSVG };
