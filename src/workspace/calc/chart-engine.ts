import { fixed } from '../../ui/number';
import { esc, fmt, num } from '../core/util';
import { sci } from './calc-math';
import type { Cell, ChartTable, Engine, Pt, Series, Tpl } from './chart-types';
/* ---------- CHART ---------- */
var PAL = ['#2E5C57', '#1FB5BD', '#C9962E', '#5F78BE', '#C1654E', '#7A5BA8', '#3DBE8B', '#8A6420'];
function lin(xs: number[], ys: number[]) {
  var n = xs.length;
  if (n < 2) return null;
  var mx = 0,
    my = 0;
  xs.forEach(function (v, i) {
    mx += v;
    my += ys[i];
  });
  mx /= n;
  my /= n;
  var sxx = 0,
    sxy = 0,
    sst = 0;
  xs.forEach(function (v, i) {
    sxx += (v - mx) * (v - mx);
    sxy += (v - mx) * (ys[i] - my);
    sst += (ys[i] - my) * (ys[i] - my);
  });
  if (!sxx) return null;
  var a = sxy / sxx,
    b = my - a * mx,
    sr = 0;
  xs.forEach(function (v, i) {
    var e = ys[i] - (a * v + b);
    sr += e * e;
  });
  return {
    a: a,
    b: b,
    r2: sst ? 1 - sr / sst : 1,
    se: n > 2 ? Math.sqrt(sr / (n - 2)) : 0,
    n: n,
    f: function (x: number) {
      return a * x + b;
    },
  };
}
function poly2(xs: number[], ys: number[]) {
  var n = xs.length;
  if (n < 3) return null;
  var s = [0, 0, 0, 0, 0],
    t = [0, 0, 0];
  xs.forEach(function (x, i) {
    var p = 1;
    for (var k = 0; k < 5; k++) {
      s[k] += p;
      if (k < 3) t[k] += p * ys[i];
      p *= x;
    }
  });
  var A = [
    [s[0], s[1], s[2], t[0]],
    [s[1], s[2], s[3], t[1]],
    [s[2], s[3], s[4], t[2]],
  ];
  for (var c = 0; c < 3; c++) {
    var p = c;
    for (var r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    var tmp = A[c];
    A[c] = A[p];
    A[p] = tmp;
    if (!A[c][c]) return null;
    for (r = 0; r < 3; r++)
      if (r !== c) {
        var f = A[r][c] / A[c][c];
        for (var k2 = c; k2 < 4; k2++) A[r][k2] -= f * A[c][k2];
      }
  }
  var c0 = A[0][3] / A[0][0],
    c1 = A[1][3] / A[1][1],
    c2 = A[2][3] / A[2][2],
    my =
      ys.reduce(function (a, b) {
        return a + b;
      }, 0) / n,
    sst = 0,
    sr = 0;
  xs.forEach(function (x, i) {
    sst += (ys[i] - my) * (ys[i] - my);
    var e = ys[i] - (c0 + c1 * x + c2 * x * x);
    sr += e * e;
  });
  return {
    c: [c0, c1, c2],
    r2: sst ? 1 - sr / sst : 1,
    f: function (x: number) {
      return c0 + c1 * x + c2 * x * x;
    },
  };
}
const r2f = (v: number) => fixed(v, 4);
function sgn(v: number, d = 4) {
  return (fmt(v, d) !== '0' && v < 0 ? ' − ' : ' + ') + fmt(Math.abs(v), d);
}
function eqLin(L: { a: number; b: number }, xv = 'x', yv = 'y') {
  return (yv || 'y') + ' = ' + fmt(L.a, 4) + (xv || 'x') + sgn(L.b);
}
function cols(t: ChartTable) {
  return t.cols;
}
var TPL: Record<string, Tpl> = {
  tpc: {
    eng: 'calib',
    grp: 'Định lượng hợp chất',
    sym: 'TPC',
    name: 'TPC – Polyphenol tổng',
    desc: 'Folin–Ciocalteu, chuẩn gallic acid, đo ở 765 nm. Kết quả theo mg GAE/g.',
    std: 'Gallic acid',
    cu: 'mg/L',
    wl: '765 nm',
    ru: 'mg GAE/g',
  },
  tfc: {
    eng: 'calib',
    grp: 'Định lượng hợp chất',
    sym: 'TFC',
    name: 'TFC – Flavonoid tổng',
    desc: 'Phương pháp AlCl₃, chuẩn quercetin, đo ở 415 nm. Kết quả theo mg QE/g.',
    std: 'Quercetin',
    cu: 'mg/L',
    wl: '415 nm',
    ru: 'mg QE/g',
  },
  brad: {
    eng: 'calib',
    grp: 'Định lượng hợp chất',
    sym: 'BSA',
    name: 'Protein – Bradford',
    desc: 'Chuẩn BSA, đo ở 595 nm. Kết quả theo mg protein/g.',
    std: 'BSA',
    cu: 'µg/mL',
    wl: '595 nm',
    ru: 'mg/g',
  },
  dpph: {
    eng: 'inh',
    grp: 'Hoạt tính chống oxy hóa',
    sym: 'DPPH',
    name: 'DPPH – Bắt gốc tự do',
    desc: '% ức chế = (A₀ − Aₘ)/A₀ × 100, đo ở 517 nm. Tính IC₅₀ từ đường hồi quy.',
    wl: '517 nm',
  },
  abts: {
    eng: 'inh',
    grp: 'Hoạt tính chống oxy hóa',
    sym: 'ABTS',
    name: 'ABTS•⁺ – Bắt gốc cation',
    desc: '% ức chế gốc ABTS•⁺, đo ở 734 nm. Tính IC₅₀.',
    wl: '734 nm',
  },
  k1: {
    eng: 'kin',
    order: 1,
    grp: 'Động học phản ứng',
    sym: 'k₁',
    name: 'Động học bậc 1',
    desc: 'ln[A] = ln[A]₀ − k·t. Tính hằng số tốc độ k và chu kỳ bán hủy t½ = ln2/k.',
  },
  k2: {
    eng: 'kin',
    order: 2,
    grp: 'Động học phản ứng',
    sym: 'k₂',
    name: 'Động học bậc 2',
    desc: '1/[A] = 1/[A]₀ + k·t. Tính k và t½ = 1/(k·[A]₀).',
  },
  k0: {
    eng: 'kin',
    order: 0,
    grp: 'Động học phản ứng',
    sym: 'k₀',
    name: 'Động học bậc 0',
    desc: '[A] = [A]₀ − k·t. Tính k và t½ = [A]₀/(2k).',
  },
  lb: {
    eng: 'lb',
    grp: 'Động học phản ứng',
    sym: 'Km',
    name: 'Enzyme – Lineweaver–Burk',
    desc: '1/v = (Km/Vmax)·1/[S] + 1/Vmax. Tính Vmax và Km.',
  },
  xy: {
    eng: 'xy',
    grp: 'Tổng quát',
    sym: 'XY',
    name: 'Biểu đồ XY tùy chỉnh',
    desc: 'Nhiều chuỗi dữ liệu, dạng điểm, đường hoặc cột, có đường xu hướng.',
  },
};
var ENG: Record<string, Engine> = {
  calib: {
    tables: function (ch) {
      var t = TPL[ch!.tpl];
      return [
        {
          k: 'std',
          name: 'Đường chuẩn ' + t.std,
          cols: [
            ['x', 'C ' + t.std + ' (' + t.cu + ')'],
            ['y', 'Độ hấp thụ A'],
          ],
        },
        {
          k: 'smp',
          name: 'Mẫu cần xác định',
          cols: [
            ['n', 'Tên mẫu'],
            ['a', 'Độ hấp thụ A'],
            ['df', 'Hệ số pha loãng'],
            ['v', 'V dịch chiết (mL)'],
            ['m', 'm mẫu (g)'],
          ],
        },
      ];
    },
    seed: function (id) {
      var S1 = (<Record<string, number[][]>>{
        tpc: [
          [0, 0.012],
          [20, 0.215],
          [40, 0.428],
          [60, 0.631],
          [80, 0.842],
          [100, 1.046],
        ],
        tfc: [
          [0, 0.005],
          [10, 0.112],
          [20, 0.228],
          [40, 0.447],
          [60, 0.671],
          [80, 0.889],
        ],
        brad: [
          [0, 0.002],
          [100, 0.098],
          [200, 0.201],
          [400, 0.389],
          [600, 0.571],
          [800, 0.746],
        ],
      })[id];
      return {
        std: S1.map(function (r) {
          return r.map(String);
        }),
        smp:
          id === 'brad'
            ? [
                ['Dịch chiết lá', '0.312', '5', '10', '0.5'],
                ['Hạt đậu', '0.488', '5', '10', '0.5'],
              ]
            : [
                ['Cao chiết A', '0.512', '10', '25', '1.0'],
                ['Cao chiết B', '0.387', '10', '25', '1.0'],
                ['Lá trà xanh', '0.745', '20', '25', '1.0'],
              ],
      };
    },
    run: function (ch, t) {
      var d = ch.data,
        P: Pt[] = [];
      (d.std || []).forEach(function (r) {
        var x = num(r[0]),
          y = num(r[1]);
        if (x != null && y != null) P.push({ x: x, y: y });
      });
      var L = lin(
        P.map(function (p) {
          return p.x;
        }),
        P.map(function (p) {
          return p.y;
        }),
      );
      var out: any = {
        xl: 'Nồng độ ' + t.std + ' (' + t.cu + ')',
        yl: 'Độ hấp thụ A (' + t.wl + ')',
        series: [{ name: 'Chuẩn ' + t.std, pts: P }],
        fits: [],
        eq: [],
        ann: [],
      };
      if (!L) {
        out.res = '<div class="need">Cần ít nhất 2 điểm chuẩn để dựng đường chuẩn.</div>';
        return out;
      }
      out.fits.push({ f: L.f, s: 0, name: 'Hồi quy tuyến tính' });
      out.eq = [eqLin(L), 'R² = ' + r2f(L.r2)];
      var lod = (3.3 * L.se) / L.a,
        loq = (10 * L.se) / L.a,
        SP: Pt[] = [],
        rows = '';
      (d.smp || []).forEach(function (r) {
        var a = num(r[1]);
        if (a == null) return;
        var c = (a - L!.b) / L!.a,
          df = num(r[2]) || 1,
          v = num(r[3]),
          m = num(r[4]),
          cc = c * df,
          val = v != null && m ? (cc * v) / 1000 / m : null;
        SP.push({ x: c, y: a, lab: r[0] });
        rows +=
          '<tr><td>' +
          esc(r[0] || '—') +
          '</td><td>' +
          fmt(a, 3) +
          '</td><td>' +
          fmt(c, 3) +
          '</td><td>' +
          fmt(cc, 3) +
          '</td><td><b>' +
          (val == null ? '—' : fmt(val, 3)) +
          '</b></td></tr>';
      });
      if (SP.length)
        out.series.push({ name: 'Mẫu', pts: SP, marker: 'diamond', ci: 2, noLine: true });
      out.res =
        '<div class="kpis"><div><span>Phương trình</span><b>' +
        eqLin(L) +
        '</b></div><div><span>R²</span><b class="' +
        (L.r2 >= 0.995 ? 'ok' : 'warn') +
        '">' +
        r2f(L.r2) +
        '</b></div><div><span>LOD</span><b>' +
        fmt(lod, 3) +
        ' ' +
        t.cu +
        '</b></div><div><span>LOQ</span><b>' +
        fmt(loq, 3) +
        ' ' +
        t.cu +
        '</b></div></div>' +
        (rows
          ? '<table class="dt"><thead><tr><th>Mẫu</th><th>A</th><th>C đo (' +
            t.cu +
            ')</th><th>C × DF</th><th>' +
            t.ru +
            '</th></tr></thead><tbody>' +
            rows +
            '</tbody></table><p class="mt">Công thức: hàm lượng = C × DF × V(mL) / 1000 / m(g).</p>'
          : '');
      if (L.r2 < 0.99)
        out.res += '<div class="need">R² < 0.99: nên kiểm tra lại điểm chuẩn bất thường.</div>';
      return out;
    },
  },
  inh: {
    tables: function () {
      return [
        {
          k: 'd',
          name: 'Số liệu đo quang (lặp lại tối đa 3 lần)',
          cols: [
            ['c', 'Nồng độ mẫu'],
            ['a1', 'A₁'],
            ['a2', 'A₂'],
            ['a3', 'A₃'],
          ],
        },
      ];
    },
    params: [
      ['a0', 'A₀ (mẫu trắng)', '0.985'],
      ['cu', 'Đơn vị nồng độ', 'µg/mL'],
    ],
    seed: function (id) {
      return {
        d:
          id === 'abts'
            ? [
                ['5', '0.652', '0.660', '0.648'],
                ['10', '0.551', '0.540', '0.546'],
                ['20', '0.402', '0.410', '0.396'],
                ['40', '0.205', '0.212', '0.199'],
                ['80', '0.071', '0.068', '0.075'],
              ]
            : [
                ['10', '0.871', '0.880', '0.866'],
                ['25', '0.735', '0.742', '0.728'],
                ['50', '0.552', '0.561', '0.548'],
                ['100', '0.312', '0.305', '0.320'],
                ['200', '0.118', '0.125', '0.121'],
              ],
      };
    },
    pseed: function (id) {
      return { a0: id === 'abts' ? '0.712' : '0.985', cu: 'µg/mL' };
    },
    run: function (ch, t) {
      var a0 = num(ch.params.a0),
        cu = ch.params.cu || '',
        P: Pt[] = [],
        rows = '';
      var out: any = {
        xl: 'Nồng độ (' + cu + ')',
        yl: '% ức chế',
        series: [],
        fits: [],
        eq: [],
        ann: [],
        hl: [{ y: 50, lab: '50 %' }],
      };
      if (!a0) {
        out.res = '<div class="need">Nhập A₀ của mẫu trắng.</div>';
        return out;
      }
      (ch.data.d || []).forEach(function (r) {
        var c = num(r[0]);
        if (c == null) return;
        var I = [1, 2, 3]
          .map(function (k) {
            return num(r[k]);
          })
          .filter(function (v) {
            return v != null;
          })
          .map(function (a) {
            return ((a0! - a) / a0!) * 100;
          });
        if (!I.length) return;
        var m =
            I.reduce(function (a, b) {
              return a + b;
            }, 0) / I.length,
          sd =
            I.length > 1
              ? Math.sqrt(
                  I.reduce(function (a, b) {
                    return a + (b - m) * (b - m);
                  }, 0) /
                    (I.length - 1),
                )
              : 0;
        P.push({ x: c, y: m, e: sd });
        rows +=
          '<tr><td>' +
          fmt(c, 3) +
          '</td><td>' +
          I.length +
          '</td><td><b>' +
          fmt(m, 2) +
          '</b></td><td>± ' +
          fmt(sd, 2) +
          '</td></tr>';
      });
      out.series.push({ name: t.sym + ' (% ức chế ± SD)', pts: P });
      var mode = ch.set.fit || 'linear',
        L =
          mode === 'log'
            ? lin(
                P.filter(function (p) {
                  return p.x > 0;
                }).map(function (p) {
                  return Math.log10(p.x);
                }),
                P.filter(function (p) {
                  return p.x > 0;
                }).map(function (p) {
                  return p.y;
                }),
              )
            : lin(
                P.map(function (p) {
                  return p.x;
                }),
                P.map(function (p) {
                  return p.y;
                }),
              );
      var ic = null;
      if (L) {
        ic = mode === 'log' ? Math.pow(10, (50 - L.b) / L.a) : (50 - L.b) / L.a;
        out.fits.push({
          f:
            mode === 'log'
              ? function (x: number) {
                  return x > 0 ? L!.a * Math.log10(x) + L!.b : NaN;
                }
              : L.f,
          s: 0,
          name: 'Hồi quy',
        });
        out.eq = [mode === 'log' ? eqLin(L, '·log x') : eqLin(L), 'R² = ' + r2f(L.r2)];
        if (isFinite(ic) && ic > 0) out.ann.push({ x: ic, y: 50, lab: 'IC₅₀ = ' + fmt(ic, 2) });
      }
      out.res =
        '<div class="kpis"><div><span>IC₅₀</span><b class="ok">' +
        (ic != null && isFinite(ic) && ic > 0 ? fmt(ic, 2) + ' ' + cu : '—') +
        '</b></div><div><span>Mô hình</span><b>' +
        (mode === 'log' ? '%I theo log C' : '%I theo C') +
        '</b></div><div><span>R²</span><b>' +
        (L ? r2f(L.r2) : '—') +
        '</b></div><div><span>A₀</span><b>' +
        fmt(a0, 3) +
        '</b></div></div><table class="dt"><thead><tr><th>C (' +
        esc(cu) +
        ')</th><th>n</th><th>% ức chế</th><th>SD</th></tr></thead><tbody>' +
        rows +
        '</tbody></table>';
      return out;
    },
  },
  kin: {
    tables: function () {
      return [
        {
          k: 'd',
          name: 'Nồng độ theo thời gian',
          cols: [
            ['t', 'Thời gian t'],
            ['c', '[A]'],
          ],
        },
      ];
    },
    params: [
      ['tu', 'Đơn vị thời gian', 'min'],
      ['cu', 'Đơn vị nồng độ', 'M'],
    ],
    seed: function (id) {
      return {
        d:
          id === 'k2'
            ? [
                [0, 0.1],
                [10, 0.0667],
                [20, 0.05],
                [30, 0.04],
                [40, 0.0333],
                [60, 0.025],
                [80, 0.02],
              ].map(function (r) {
                return r.map(String);
              })
            : id === 'k0'
              ? [
                  [0, 1],
                  [5, 0.9],
                  [10, 0.81],
                  [15, 0.7],
                  [20, 0.6],
                  [30, 0.41],
                  [40, 0.2],
                ].map(function (r) {
                  return r.map(String);
                })
              : [
                  [0, 1],
                  [5, 0.78],
                  [10, 0.61],
                  [15, 0.47],
                  [20, 0.37],
                  [30, 0.22],
                  [40, 0.135],
                  [60, 0.05],
                ].map(function (r) {
                  return r.map(String);
                }),
      };
    },
    pseed: function () {
      return { tu: 'min', cu: 'M' };
    },
    run: function (ch, t) {
      var tu = ch.params.tu || '',
        cu = ch.params.cu || '',
        P: Pt[] = [];
      (ch.data.d || []).forEach(function (r) {
        var x = num(r[0]),
          y = num(r[1]);
        if (x != null && y != null && y > 0) P.push({ x: x, y: y });
      });
      var tr = [
          function (c: number) {
            return c;
          },
          function (c: number) {
            return Math.log(c);
          },
          function (c: number) {
            return 1 / c;
          },
        ],
        lab = ['[A]', 'ln[A]', '1/[A]'],
        o = t.order as number,
        fits = [0, 1, 2].map(function (k) {
          return lin(
            P.map(function (p) {
              return p.x;
            }),
            P.map(function (p) {
              return tr[k](p.y);
            }),
          );
        });
      var L = fits[o],
        view = ch.set.view || 'lin',
        out: any = {
          xl: 'Thời gian (' + tu + ')',
          yl:
            view === 'raw'
              ? '[A] (' + cu + ')'
              : lab[o] + (o === 0 ? ' (' + cu + ')' : o === 2 ? ' (' + cu + '⁻¹)' : ''),
          series: [],
          fits: [],
          eq: [],
          ann: [],
        };
      if (!L) {
        out.res = '<div class="need">Cần ít nhất 2 điểm có nồng độ dương.</div>';
        out.series.push({ name: '[A]', pts: P });
        return out;
      }
      var k = o === 2 ? L.a : -L.a,
        A0 = o === 0 ? L.b : o === 1 ? Math.exp(L.b) : 1 / L.b,
        th = o === 0 ? A0 / (2 * k) : o === 1 ? Math.LN2 / k : 1 / (k * A0);
      if (view === 'raw') {
        out.series.push({ name: '[A] thực nghiệm', pts: P });
        out.fits.push({
          f:
            o === 0
              ? function (x: number) {
                  return A0 - k * x;
                }
              : o === 1
                ? function (x: number) {
                    return A0 * Math.exp(-k * x);
                  }
                : function (x: number) {
                    return 1 / (1 / A0 + k * x);
                  },
          s: 0,
          name: 'Mô hình bậc ' + o,
        });
        out.eq = [
          '[A] = ' +
            (o === 0
              ? fmt(A0, 4) + ' − ' + fmt(k, 4) + '·t'
              : o === 1
                ? fmt(A0, 4) + '·e^(−' + fmt(k, 4) + '·t)'
                : '1 / (' + fmt(1 / A0, 3) + ' + ' + fmt(k, 4) + '·t)'),
        ];
      } else {
        out.series.push({
          name: lab[o],
          pts: P.map(function (p) {
            return { x: p.x, y: tr[o](p.y) };
          }),
        });
        out.fits.push({ f: L.f, s: 0, name: 'Hồi quy' });
        out.eq = [eqLin(L, 't', lab[o]), 'R² = ' + r2f(L.r2)];
      }
      if (isFinite(th) && th > 0 && view === 'raw')
        out.ann.push({ x: th, y: A0 / 2, lab: 't½ = ' + fmt(th, 2) });
      var ku = o === 0 ? cu + '·' + tu + '⁻¹' : o === 1 ? tu + '⁻¹' : cu + '⁻¹·' + tu + '⁻¹',
        best = [0, 1, 2].reduce(function (a, b) {
          return fits[b] && (!fits[a] || fits[b].r2 > fits[a].r2) ? b : a;
        }, 0);
      out.res =
        '<div class="kpis"><div><span>Hằng số tốc độ k</span><b class="ok">' +
        sci(k).replace(/<[^>]+>/g, function (m) {
          return m;
        }) +
        ' ' +
        ku +
        '</b></div><div><span>t½</span><b>' +
        (isFinite(th) && th > 0 ? fmt(th, 3) + ' ' + tu : '—') +
        '</b></div><div><span>[A]₀ (hồi quy)</span><b>' +
        fmt(A0, 4) +
        ' ' +
        cu +
        '</b></div><div><span>R²</span><b>' +
        r2f(L.r2) +
        '</b></div></div>' +
        '<table class="dt"><thead><tr><th>Bậc phản ứng</th><th>Đồ thị tuyến tính</th><th>R²</th><th></th></tr></thead><tbody>' +
        [0, 1, 2]
          .map(function (b) {
            return (
              '<tr' +
              (b === o ? ' style="background:var(--g50)"' : '') +
              '><td>Bậc ' +
              b +
              '</td><td>' +
              lab[b] +
              ' theo t</td><td><b>' +
              (fits[b] ? r2f(fits[b].r2) : '—') +
              '</b></td><td>' +
              (b === best ? '<span class="badge2">Phù hợp nhất</span>' : '') +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>' +
        (best !== o
          ? '<div class="need">Dữ liệu phù hợp với bậc ' +
            best +
            ' hơn (R² cao hơn). Thử mẫu <a href="#" data-act="switchTpl" data-k="k' +
            best +
            '">Động học bậc ' +
            best +
            '</a>.</div>'
          : '');
      return out;
    },
  },
  lb: {
    tables: function () {
      return [
        {
          k: 'd',
          name: 'Vận tốc đầu theo nồng độ cơ chất',
          cols: [
            ['s', '[S]'],
            ['v', 'v₀'],
          ],
        },
      ];
    },
    params: [
      ['su', 'Đơn vị [S]', 'mM'],
      ['vu', 'Đơn vị v₀', 'µmol/min'],
    ],
    seed: function () {
      return {
        d: [
          [0.5, 0.33],
          [1, 0.5],
          [2, 0.667],
          [4, 0.8],
          [8, 0.889],
        ].map(function (r) {
          return r.map(String);
        }),
      };
    },
    pseed: function () {
      return { su: 'mM', vu: 'µmol/min' };
    },
    run: function (ch) {
      var su = ch.params.su || '',
        vu = ch.params.vu || '',
        P: { s: number; v: number }[] = [];
      (ch.data.d || []).forEach(function (r) {
        var s = num(r[0]),
          v = num(r[1]);
        if (s && v) P.push({ s: s, v: v });
      });
      var L = lin(
          P.map(function (p) {
            return 1 / p.s;
          }),
          P.map(function (p) {
            return 1 / p.v;
          }),
        ),
        view = ch.set.view || 'lin';
      var out: any = {
        xl: view === 'raw' ? '[S] (' + su + ')' : '1/[S] (' + su + '⁻¹)',
        yl: view === 'raw' ? 'v₀ (' + vu + ')' : '1/v₀',
        series: [],
        fits: [],
        eq: [],
        ann: [],
      };
      if (!L) {
        out.res = '<div class="need">Cần ít nhất 2 điểm.</div>';
        return out;
      }
      var Vm = 1 / L.b,
        Km = L.a / L.b;
      if (view === 'raw') {
        out.series.push({
          name: 'v₀',
          pts: P.map(function (p) {
            return { x: p.s, y: p.v };
          }),
        });
        out.fits.push({
          f: function (x: number) {
            return (Vm * x) / (Km + x);
          },
          s: 0,
          name: 'Michaelis–Menten',
        });
        out.eq = ['v = ' + fmt(Vm, 3) + '·[S] / (' + fmt(Km, 3) + ' + [S])'];
        out.hl = [{ y: Vm, lab: 'Vmax' }];
      } else {
        out.series.push({
          name: '1/v₀',
          pts: P.map(function (p) {
            return { x: 1 / p.s, y: 1 / p.v };
          }),
        });
        out.fits.push({ f: L.f, s: 0, name: 'Hồi quy' });
        out.eq = [eqLin(L, '·(1/[S])', '1/v'), 'R² = ' + r2f(L.r2)];
      }
      out.res =
        '<div class="kpis"><div><span>Vmax</span><b class="ok">' +
        fmt(Vm, 4) +
        ' ' +
        vu +
        '</b></div><div><span>Km</span><b class="ok">' +
        fmt(Km, 4) +
        ' ' +
        su +
        '</b></div><div><span>Km/Vmax</span><b>' +
        fmt(L.a, 4) +
        '</b></div><div><span>R²</span><b>' +
        r2f(L.r2) +
        '</b></div></div>';
      return out;
    },
  },
  xy: {
    tables: function (ch) {
      var c = [['x', (ch && ch.params.xn) || 'X']];
      (ch ? ch.params.sn : ['Chuỗi 1', 'Chuỗi 2']).forEach(function (n: string, i: number) {
        c.push(['y' + i, n]);
      });
      return [{ k: 'd', name: 'Dữ liệu', cols: c, dyn: true }];
    },
    params: [['xn', 'Tên cột X', 'Nhiệt độ (°C)']],
    seed: function () {
      return {
        d: [
          ['60', '4.8', '3.9'],
          ['65', '5.2', '4.3'],
          ['70', '5.6', '4.6'],
          ['75', '6.0', '4.8'],
          ['80', '6.3', '5.1'],
          ['85', '6.1', '5.0'],
        ],
      };
    },
    pseed: function () {
      return { xn: 'Nhiệt độ (°C)', sn: ['Ethanol 96%', 'Methanol'] };
    },
    run: function (ch) {
      var cats: Cell[] = [],
        ser: Series[] = ((ch.params.sn || []) as string[]).map(function (n, i) {
          var P: Pt[] = [];
          (ch.data.d || []).forEach(function (r, j) {
            var x = num(r[0]),
              y = num(r[i + 1]);
            if (ch.set.type === 'bar') {
              if (i === 0) cats.push(r[0]);
              if (y != null) P.push({ x: j, y: y });
            } else if (x != null && y != null) P.push({ x: x, y: y });
          });
          return { name: n, pts: P };
        });
      var out: any = {
          xl: ch.params.xn || 'X',
          yl: ch.params.yn || 'Y',
          series: ser,
          fits: [],
          eq: [],
          ann: [],
          cats: ch.set.type === 'bar' ? cats : null,
        },
        tr = ch.set.trend || 'none',
        rows = '';
      if (tr !== 'none' && ch.set.type !== 'bar')
        ser.forEach(function (s, i) {
          var xs = s.pts.map(function (p) {
              return p.x;
            }),
            ys = s.pts.map(function (p) {
              return p.y;
            }),
            F = null,
            e = '';
          if (tr === 'linear') {
            F = lin(xs, ys);
            if (F) e = eqLin(F);
          } else if (tr === 'poly2') {
            F = poly2(xs, ys);
            if (F) e = 'y = ' + fmt(F.c[2], 5) + 'x²' + sgn(F.c[1]) + 'x' + sgn(F.c[0]);
          } else if (tr === 'exp') {
            var ok = s.pts.filter(function (p) {
                return p.y > 0;
              }),
              G = lin(
                ok.map(function (p) {
                  return p.x;
                }),
                ok.map(function (p) {
                  return Math.log(p.y);
                }),
              );
            if (G) {
              var A = Math.exp(G.b);
              F = {
                r2: G.r2,
                f: function (x: number) {
                  return A * Math.exp(G!.a * x);
                },
              };
              e = 'y = ' + fmt(A, 4) + '·e^(' + fmt(G.a, 4) + 'x)';
            }
          } else if (tr === 'log') {
            var ok2 = s.pts.filter(function (p) {
                return p.x > 0;
              }),
              H = lin(
                ok2.map(function (p) {
                  return Math.log(p.x);
                }),
                ok2.map(function (p) {
                  return p.y;
                }),
              );
            if (H) {
              F = {
                r2: H.r2,
                f: function (x: number) {
                  return x > 0 ? H!.a * Math.log(x) + H!.b : NaN;
                },
              };
              e = 'y = ' + fmt(H.a, 4) + '·ln x' + sgn(H.b);
            }
          }
          if (F) {
            out.fits.push({ f: F.f, s: i, name: s.name });
            rows +=
              '<tr><td><i class="sw" style="background:' +
              (ch.set.colors[i] || PAL[i % 8]) +
              '"></i>' +
              esc(s.name) +
              '</td><td>' +
              e +
              '</td><td><b>' +
              r2f(F.r2) +
              '</b></td></tr>';
          }
        });
      out.res = rows
        ? '<table class="dt"><thead><tr><th>Chuỗi</th><th>Phương trình xu hướng</th><th>R²</th></tr></thead><tbody>' +
          rows +
          '</tbody></table>'
        : '<p class="mt">Bật đường xu hướng trong phần Tùy chỉnh để xem phương trình hồi quy.</p>';
      var st = ser
        .map(function (s) {
          var ys = s.pts.map(function (p) {
            return p.y;
          });
          if (!ys.length) return '';
          var m =
            ys.reduce(function (a, b) {
              return a + b;
            }, 0) / ys.length;
          return (
            '<div><span>' +
            esc(s.name) +
            '</span><b>max ' +
            fmt(Math.max.apply(null, ys), 3) +
            ' · TB ' +
            fmt(m, 3) +
            '</b></div>'
          );
        })
        .join('');
      out.res = '<div class="kpis">' + st + '</div>' + out.res;
      return out;
    },
  },
};

export { PAL, TPL, ENG };
