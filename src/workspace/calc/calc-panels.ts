import { iconSvg } from '../../ui/icon';
import { iptClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { balState, cst, phState, ucState, unitSel } from './calc';
import { $, esc, fmt, num } from '../core/util';
import { DIM, balance, frB, parseF, sci, toB } from './calc-math';
import { ATOM } from '../core/constants';
/* pH */
function phPanel() {
  var p = phState();
  var modes = [
    ['sa', 'Acid mạnh'],
    ['sb', 'Base mạnh'],
    ['wa', 'Acid yếu'],
    ['wb', 'Base yếu'],
    ['h', '[H⁺] ↔ pH'],
  ];
  return (
    '<div class="solve"><small>Loại</small>' +
    modes
      .map(function (m) {
        return (
          '<button class="pill' +
          (p.mode === m[0] ? ' on' : '') +
          '" data-act="phMode" data-k="' +
          m[0] +
          '">' +
          m[1] +
          '</button>'
        );
      })
      .join('') +
    '</div><div class="vars">' +
    (p.mode === 'h'
      ? '<div class="vr"><label><i>pH</i>pH hoặc để trống</label><div class="qr"><input data-ph="pH" value="' +
        esc(p.pH || '') +
        '" placeholder="VD: 3.5"><select data-menu="1" disabled><option>—</option></select></div></div><div class="vr"><label><i>[H⁺]</i>Nồng độ H⁺</label><div class="qr"><input data-ph="H" value="' +
        esc(p.H || '') +
        '" placeholder="VD: 1e-4"><select data-menu="1" disabled><option>M</option></select></div></div>'
      : '<div class="vr"><label><i>C</i>Nồng độ</label><div class="qr"><input data-ph="C" value="' +
        esc(p.C) +
        '">' +
        unitSel('conc', p.Cu, 'data-ph="Cu"') +
        '</div></div>' +
        (p.mode[0] === 's'
          ? '<div class="vr"><label><i>n</i>Số ' +
            (p.mode === 'sa' ? 'H⁺' : 'OH⁻') +
            ' phân ly</label><div class="qr"><input data-ph="n" value="' +
            esc(p.n) +
            '"><select data-menu="1" disabled><option>—</option></select></div></div>'
          : '<div class="vr"><label><i>K</i>Hằng số phân ly</label><div class="qr"><input data-ph="K" value="' +
            esc(p.K) +
            '"><select data-menu="1" data-ph="kt"><option' +
            (p.kt === 'Ka' ? ' selected' : '') +
            '>Ka</option><option' +
            (p.kt === 'pKa' ? ' selected' : '') +
            '>pKa</option></select></div></div>')) +
    '</div><div class="cres" id="cres"></div>'
  );
}
function phRun() {
  var p = phState(),
    out = '',
    st = '';
  var H;
  if (p.mode === 'h') {
    var a = num(p.pH),
      b = num(p.H);
    if (a != null) {
      H = Math.pow(10, -a);
      st = '[H⁺] = 10<sup>−pH</sup> = 10<sup>−' + fmt(a, 3) + '</sup>';
    } else if (b != null && b > 0) {
      H = b;
      st = 'pH = −log[H⁺] = −log(' + sci(b) + ')';
    } else {
      $('cres').innerHTML = '<div class="need">Nhập pH hoặc [H⁺].</div>';
      $('steps').innerHTML = '<p class="mt">Nhập dữ kiện để xem lời giải.</p>';
      return;
    }
  } else {
    var C = num(p.C);
    if (C == null || C <= 0) {
      $('cres').innerHTML = '<div class="need">Nhập nồng độ.</div>';
      return;
    }
    C = toB(C, 'conc', p.Cu);
    if (p.mode === 'sa') {
      var n = num(p.n) || 1;
      H = n * C;
      st = '[H⁺] = n × C = ' + n + ' × ' + sci(C) + ' = ' + sci(H) + ' M';
    } else if (p.mode === 'sb') {
      var n2 = num(p.n) || 1,
        OH = n2 * C;
      H = 1e-14 / OH;
      st = '[OH⁻] = n × C = ' + sci(OH) + ' M<br>[H⁺] = K<sub>w</sub> / [OH⁻] = ' + sci(H) + ' M';
    } else {
      var K = num(p.K);
      if (K == null) {
        $('cres').innerHTML = '<div class="need">Nhập hằng số phân ly.</div>';
        return;
      }
      if (p.kt === 'pKa') K = Math.pow(10, -K);
      var x = (-K + Math.sqrt(K * K + 4 * K * C)) / 2;
      st =
        (p.mode === 'wa' ? '[H⁺]' : '[OH⁻]') +
        ' = (−K + √(K² + 4KC)) / 2<br>= (−' +
        sci(K) +
        ' + √(' +
        sci(K * K) +
        ' + 4·' +
        sci(K) +
        '·' +
        sci(C) +
        ')) / 2 = ' +
        sci(x) +
        ' M<br>Độ điện ly α = ' +
        fmt((x / C) * 100, 2) +
        ' %';
      H = p.mode === 'wa' ? x : 1e-14 / x;
    }
  }
  var pH = -Math.log10(H);
  $('steps').innerHTML =
    '<ol><li><span>Tính nồng độ ion</span><div class="m">' +
    st +
    '</div></li><li><span>pH = −log[H⁺]</span><div class="m hl">pH = ' +
    fmt(pH, 3) +
    '</div></li><li><span>pOH = 14 − pH</span><div class="m">pOH = ' +
    fmt(14 - pH, 3) +
    '</div></li></ol>';
  var pos = (Math.max(0, Math.min(14, pH)) / 14) * 100;
  $('cres').innerHTML =
    '<div class="big-r"><span class="tagm">pH</span><b>' +
    fmt(pH, 2) +
    '</b><div class="alt"><span>pOH ' +
    fmt(14 - pH, 2) +
    '</span><span>[H⁺] ' +
    sci(H) +
    ' M</span><span>[OH⁻] ' +
    sci(1e-14 / H) +
    ' M</span></div></div><div class="phscale"><div class="bar"></div><i style="left:' +
    pos +
    '%"></i><div class="ticks"><span>0</span><span>7</span><span>14</span></div></div><button ' +
    btnClass(['sm']) +
    ' data-act="saveHist">' +
    iconSvg('save') +
    'Lưu kết quả</button>';
  $('cres').dataset.r = 'pH = ' + fmt(pH, 2);
}

function pretty(f: string) {
  return esc(f).replace(/(\d+)/g, '<sub>$1</sub>');
}
function balPanel() {
  var b = balState();
  return (
    '<div class="vars"><div class="vr" style="grid-template-columns:1fr"><label><i>⇌</i>Phương trình phản ứng</label><input ' +
    iptClass('mono') +
    ' data-bal value="' +
    esc(b.eq) +
    '" placeholder="VD: Fe + O2 -> Fe2O3" style="height:36.8px"></div></div>' +
    '<div class="presets"><small>Ví dụ</small>' +
    [
      'Fe + O2 -> Fe2O3',
      'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O',
      'C3H8 + O2 -> CO2 + H2O',
      'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O',
      'Al + H2SO4 -> Al2(SO4)3 + H2',
    ]
      .map(function (e) {
        return (
          '<button class="chip" data-act="balEx" data-e="' +
          esc(e) +
          '">' +
          pretty(e).replace('-&gt;', '→') +
          '</button>'
        );
      })
      .join('') +
    '</div><div class="cres" id="cres"></div>'
  );
}
function balRun() {
  var b = balState();
  try {
    var r = balance(b.eq || '');
    var sp = r.L.concat(r.R),
      part = function (a: string[], o: number) {
        return a
          .map(function (s, i) {
            var c = r.co[i + o];
            return (c > 1 ? '<b class="co">' + c + '</b>' : '') + pretty(s.replace(/^\d+/, ''));
          })
          .join(' + ');
      };
    $('cres').innerHTML =
      '<div class="big-r"><span class="tagm">Phương trình đã cân bằng</span><div class="eqb">' +
      part(r.L, 0) +
      ' <span>→</span> ' +
      part(r.R, r.L.length) +
      '</div></div><table class="dt"><thead><tr><th>Nguyên tố</th><th>Vế trái</th><th>Vế phải</th><th></th></tr></thead><tbody>' +
      r.els
        .map(function (e) {
          var lt = 0,
            rt = 0;
          sp.forEach(function (s, i) {
            var n = (r.comp[i][e] || 0) * r.co[i];
            if (i < r.L.length) lt += n;
            else rt += n;
          });
          return (
            '<tr><td><b>' +
            e +
            '</b></td><td>' +
            lt +
            '</td><td>' +
            rt +
            '</td><td style="color:#2E9E73">' +
            (lt === rt ? '✓' : '✗') +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table><button ' +
      btnClass(['sm']) +
      ' data-act="saveHist">' +
      iconSvg('save') +
      'Lưu kết quả</button>';
    $('cres').dataset.r = r.co.join(' : ');
    $('steps').innerHTML =
      '<ol><li><span>Lập hệ phương trình bảo toàn</span><div class="m">' +
      r.els
        .map(function (e) {
          return (
            e +
            ': ' +
            sp
              .map(function (s, i) {
                var n = r.comp[i][e] || 0;
                return n ? (i < r.L.length ? '+' : '−') + n + 'x<sub>' + (i + 1) + '</sub>' : '';
              })
              .join(' ')
              .replace(/^\+/, '') +
            ' = 0'
          );
        })
        .join('<br>') +
      '</div></li><li><span>Giải bằng khử Gauss, đặt hệ số nhỏ nhất nguyên</span><div class="m hl">' +
      r.co
        .map(function (c, i) {
          return 'x<sub>' + (i + 1) + '</sub>=' + c;
        })
        .join(', ') +
      '</div></li></ol>';
  } catch (e) {
    $('cres').innerHTML =
      '<div class="need err2">' +
      (typeof e === 'string' && e.length > 3
        ? esc(e)
        : typeof e === 'string'
          ? 'Không đọc được công thức (nguyên tố "' + esc(e) + '").'
          : 'Không đọc được công thức.') +
      '</div>';
    $('steps').innerHTML = '<p class="mt">Nhập phương trình hợp lệ để xem lời giải.</p>';
  }
}
/* molar mass */
function mmF() {
  var st = cst();
  return st.mm ?? (st.mm = 'CuSO4·5H2O');
}
function mmPanel() {
  var f = mmF();
  var pt = [
    'H',
    'C',
    'N',
    'O',
    'Na',
    'Mg',
    'Al',
    'Si',
    'P',
    'S',
    'Cl',
    'K',
    'Ca',
    'Mn',
    'Fe',
    'Cu',
    'Zn',
    'Ag',
    'Br',
    'I',
    'Ba',
    '(',
    ')',
    '·',
  ];
  return (
    '<div class="vars"><div class="vr" style="grid-template-columns:1fr"><label><i>M</i>Công thức hóa học</label><input ' +
    iptClass('mono') +
    ' data-mm value="' +
    esc(f) +
    '" style="height:36.8px" autocomplete="off"></div></div><div class="ptbl">' +
    pt
      .map(function (e) {
        return '<button data-el="' + e + '">' + e + '</button>';
      })
      .join('') +
    '</div><div class="cres" id="cres"></div>'
  );
}
function mmRun() {
  var f = mmF();
  try {
    var c = parseF(f),
      M = 0;
    if (!Object.keys(c).length) throw 0;
    Object.keys(c).forEach(function (e) {
      M += ATOM[e] * c[e];
    });
    $('cres').innerHTML =
      '<div class="big-r"><span class="tagm">Khối lượng mol</span><b>' +
      fmt(M, 3) +
      '<em>g/mol</em></b></div><div class="compbar">' +
      Object.keys(c)
        .map(function (e, i) {
          return (
            '<i style="flex:' +
            (ATOM[e] * c[e]) / M +
            ';background:' +
            ['#2E5C57', '#1FB5BD', '#C9962E', '#5F78BE', '#C1654E', '#7A5BA8', '#5E9C8F'][i % 7] +
            '" title="' +
            e +
            '"></i>'
          );
        })
        .join('') +
      '</div><table class="dt"><thead><tr><th>Nguyên tố</th><th>Số nguyên tử</th><th>A (g/mol)</th><th>Khối lượng</th><th>% khối lượng</th></tr></thead><tbody>' +
      Object.keys(c)
        .map(function (e) {
          return (
            '<tr><td><b>' +
            e +
            '</b></td><td>' +
            c[e] +
            '</td><td>' +
            ATOM[e] +
            '</td><td>' +
            fmt(ATOM[e] * c[e], 3) +
            '</td><td>' +
            fmt(((ATOM[e] * c[e]) / M) * 100, 2) +
            ' %</td></tr>'
          );
        })
        .join('') +
      '</tbody></table><button ' +
      btnClass(['sm']) +
      ' data-act="saveHist">' +
      iconSvg('save') +
      'Lưu kết quả</button>';
    $('cres').dataset.r = 'M(' + f + ') = ' + fmt(M, 3) + ' g/mol';
    $('steps').innerHTML =
      '<ol><li><span>M = Σ nᵢ × Aᵢ</span><div class="m">' +
      Object.keys(c)
        .map(function (e) {
          return c[e] + '×' + ATOM[e];
        })
        .join(' + ') +
      '</div></li><li><span>Kết quả</span><div class="m hl">M = ' +
      fmt(M, 3) +
      ' g/mol</div></li></ol>';
  } catch (e) {
    $('cres').innerHTML =
      '<div class="need err2">' +
      (typeof e === 'string'
        ? 'Không nhận ra nguyên tố "' + esc(e) + '".'
        : 'Công thức chưa hợp lệ.') +
      '</div>';
    $('steps').innerHTML = '';
  }
}
/* unit converter */
function unitPanel() {
  var u = ucState();
  var ds = ['mass', 'vol', 'amt', 'conc', 'mconc', 'pres', 'temp', 'dens', 'en'];
  return (
    '<div class="solve"><small>Đại lượng</small>' +
    ds
      .map(function (d) {
        return (
          '<button class="pill' +
          (u.d === d ? ' on' : '') +
          '" data-act="ucDim" data-k="' +
          d +
          '">' +
          DIM[d].n +
          '</button>'
        );
      })
      .join('') +
    '</div><div class="vars"><div class="vr"><label><i>x</i>Giá trị</label><div class="qr"><input data-uc="v" value="' +
    esc(u.v) +
    '" inputmode="decimal">' +
    unitSel(u.d, u.f in DIM[u.d].u ? u.f : DIM[u.d].b, 'data-uc="f"') +
    '</div></div>' +
    (u.d === 'conc' || u.d === 'mconc'
      ? '<div class="vr"><label><i>M</i>Khối lượng mol (để đổi mol ↔ khối lượng)</label><div class="qr"><input data-uc="M" value="' +
        esc(u.M || '') +
        '" placeholder="VD: 58.44"><select data-menu="1" disabled><option>g/mol</option></select></div></div>'
      : '') +
    '</div><div class="cres" id="cres"></div>'
  );
}
function unitRun() {
  var u = ucState(),
    v = num(u.v),
    f = u.f in DIM[u.d].u ? u.f : DIM[u.d].b;
  if (v == null) {
    $('cres').innerHTML = '<div class="need">Nhập giá trị cần đổi.</div>';
    $('steps').innerHTML = '';
    return;
  }
  var b = toB(v, u.d, f),
    rows = Object.keys(DIM[u.d].u).map(function (x) {
      return [x, frB(b, u.d, x)];
    }),
    M = num(u.M);
  if (M && (u.d === 'conc' || u.d === 'mconc')) {
    var od = u.d === 'conc' ? 'mconc' : 'conc',
      ob = u.d === 'conc' ? b * M : b / M;
    rows = rows.concat(
      Object.keys(DIM[od].u).map(function (x) {
        return [x, frB(ob, od, x)];
      }),
    );
  }
  $('cres').innerHTML =
    '<div class="ugrid">' +
    rows
      .map(function (r) {
        return (
          '<div class="' +
          (r[0] === f ? 'on' : '') +
          '"><b>' +
          sci(r[1] as number) +
          '</b><span>' +
          r[0] +
          '</span></div>'
        );
      })
      .join('') +
    '</div>';
  $('cres').dataset.r = v + ' ' + f;
  $('steps').innerHTML =
    '<ol><li><span>Đổi về đơn vị chuẩn</span><div class="m">' +
    v +
    ' ' +
    f +
    ' = ' +
    sci(b) +
    ' ' +
    DIM[u.d].b +
    '</div></li><li><span>Đổi sang đơn vị đích</span><div class="m">x<sub>đích</sub> = x<sub>chuẩn</sub> / hệ số đơn vị' +
    (u.d === 'temp' ? '<br>T(°C) = T(K) − 273.15 · T(°F) = T(°C)×9/5 + 32' : '') +
    '</div></li></ol>';
}

export { phPanel, phRun, balPanel, balRun, mmPanel, mmRun, unitPanel, unitRun };
