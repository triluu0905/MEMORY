import { cardHead } from '../../ui/card-head';
import { iconSvg } from '../../ui/icon';
import { iptClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { pageHead } from '../../ui/page-head';
import { CALCS } from './calc-catalog';
import type { CalcDef, Vals } from './calc-catalog';
import { S, save } from '../core/state';
import { crumb, spaceName } from '../shell/topbar';
import { href, route } from '../core/route';
import { $, esc, fmt, num } from '../core/util';
import { DIM, frB, parseF, sci, sciT, toB } from './calc-math';
import {
  balPanel,
  balRun,
  mmPanel,
  mmRun,
  phPanel,
  phRun,
  unitPanel,
  unitRun,
} from './calc-panels';
import { language, translateText } from '../../lib/i18n';
import { ATOM } from '../core/constants';
import type { CalcState } from '../../lib/workspace-types';
function C_(id: string | null | undefined) {
  return (
    CALCS.find(function (c) {
      return c.id === id;
    }) || CALCS[0]
  );
}
function cst(): CalcState {
  var c = (S.calc = S.calc || ({} as CalcState));
  c.t = c.t || {};
  c.v = c.v || {};
  c.ou = c.ou || {};
  c.h = c.h || [];
  return c;
}
/* Panel inputs, created with defaults on first use: an action or input may run before its panel draws. */
function phState() {
  var st = cst();
  return st.ph || (st.ph = { mode: 'sa', C: '0.01', Cu: 'M', n: '1', K: '1.8e-5', kt: 'Ka' });
}
function balState() {
  var st = cst();
  return st.bal || (st.bal = { eq: 'C6H12O6 + O2 -> CO2 + H2O' });
}
function ucState() {
  var st = cst();
  return st.uc || (st.uc = { d: 'conc', v: '250', f: 'mM' });
}
function cval(c: CalcDef, k: string) {
  var st = cst();
  st.v[c.id] = st.v[c.id] || {};
  var r = st.v[c.id][k];
  if (!r) {
    var d = c.v!.find(function (x) {
      return x[0] === k;
    })!;
    r = st.v[c.id][k] = { v: d[5], u: d[4] };
  }
  return r;
}
function ctarget(c: CalcDef): string {
  return cst().t[c.id] || c.t;
}
function vCalc() {
  crumb([spaceName(), 'Tính toán']);
  var cur = C_(route.id),
    grp: string[] = [];
  CALCS.forEach(function (c) {
    if (grp.indexOf(c.g) < 0) grp.push(c.g);
  });
  return (
    '<div class="view">' +
    pageHead('Tính toán', 'Chọn đại lượng cần tính, rồi nhập các giá trị còn lại.') +
    '<div class="cwrap"><nav class="card clist" aria-label="Danh sách công thức">' +
    grp
      .map(function (g) {
        return (
          '<div class="cg"><small>' +
          g +
          '</small>' +
          CALCS.filter(function (c) {
            return c.g === g;
          })
            .map(function (c) {
              return (
                '<a href="' +
                esc(href('calc', c.id)) +
                '" class="ci' +
                (c.id === cur.id ? ' on' : '') +
                '"><span class="cs">' +
                c.sym +
                '</span>' +
                c.name +
                '</a>'
              );
            })
            .join('') +
          '</div>'
        );
      })
      .join('') +
    '</nav>' +
    '<section class="card cpanel" id="cpanel">' +
    calcPanel(cur) +
    '</section>' +
    '<aside class="cside"><div class="card">' +
    cardHead({
      title: 'Lời giải',
      note: 'Các bước thay số',
      end: '<span class="tagm">step</span>',
    }) +
    '<div class="steps" id="steps"></div></div>' +
    '<div class="card">' +
    cardHead({ title: 'Hằng số', note: 'Giá trị tham chiếu' }) +
    '<dl class="consts"><dt>R</dt><dd>0.082057 L·atm·mol⁻¹·K⁻¹<br>8.3145 J·mol⁻¹·K⁻¹</dd><dt>N<sub>A</sub></dt><dd>6.02214×10²³ mol⁻¹</dd><dt>V<sub>m</sub></dt><dd>22.414 L/mol (0 °C, 1 atm)</dd><dt>K<sub>w</sub></dt><dd>1.0×10⁻¹⁴ (25 °C)</dd><dt>F</dt><dd>96 485 C/mol</dd></dl></div>' +
    '<div class="card">' +
    cardHead({
      title: 'Lịch sử',
      note: 'Đã lưu',
      end: cst().h.length
        ? '<button ' + btnClass(['sm']) + ' data-act="clrHist">' + iconSvg('trash') + 'Xóa</button>'
        : '',
    }) +
    '<ul class="hist">' +
    (cst().h.length
      ? cst()
          .h.map(function (h) {
            return (
              '<li><a href="' +
              esc(href('calc', h.id)) +
              '"><b>' +
              h.n +
              '</b><span>' +
              h.r +
              '</span></a></li>'
            );
          })
          .join('')
      : '<li class="mt">Chưa có kết quả đã lưu.</li>') +
    '</ul></div></aside></div></div>'
  );
}
function unitSel(d: string, u: string, attrs: string) {
  return (
    '<select data-menu="1" ' +
    attrs +
    '>' +
    Object.keys(DIM[d].u)
      .map(function (x) {
        return '<option' + (x === u ? ' selected' : '') + '>' + x + '</option>';
      })
      .join('') +
    '</select>'
  );
}
function calcPanel(c: CalcDef) {
  var h =
    '<div class="cph"><span class="big">' +
    c.sym +
    '</span><div><span class="tagm">' +
    c.g +
    '</span><h2>' +
    c.name +
    '</h2><p>' +
    c.desc +
    '</p></div></div>';
  if (c.custom)
    return (
      h +
      '<div class="cpb">' +
      (<Record<string, () => string>>{
        ph: phPanel,
        bal: balPanel,
        mmass: mmPanel,
        unit: unitPanel,
      })[c.id]() +
      '</div>'
    );
  var t = ctarget(c),
    vs = c.v!;
  h += '<div class="cpb"><div class="eq big">' + c.eq + '</div>';
  if (c.presets)
    h +=
      '<div class="presets"><small>Mẫu có sẵn</small>' +
      c.presets
        .map(function (p, i) {
          return '<button class="chip" data-act="preset" data-i="' + i + '">' + p[0] + '</button>';
        })
        .join('') +
      '</div>';
  h +=
    '<div class="solve"><small>Tìm</small>' +
    vs
      .filter(function (v) {
        return !v[6];
      })
      .map(function (v) {
        return (
          '<button class="pill' +
          (v[0] === t ? ' on' : '') +
          '" data-act="target" data-k="' +
          v[0] +
          '"><span>' +
          v[2] +
          '</span><em>' +
          v[1] +
          '</em></button>'
        );
      })
      .join('') +
    '</div><div class="vars">';
  vs.forEach(function (v) {
    var k = v[0],
      r = cval(c, k),
      isT = k === t;
    h +=
      '<div class="vr' +
      (isT ? ' tgt' : '') +
      '"><label for="cv_' +
      k +
      '"><i>' +
      v[2] +
      '</i>' +
      v[1] +
      '</label>' +
      (isT
        ? '<div class="qr res"><output id="cOut">—</output>' +
          (v[3] === 'none' || v[3] === 'pct'
            ? '<select data-menu="1" disabled><option>' +
              (v[3] === 'pct' ? '%' : '—') +
              '</option></select>'
            : unitSel(v[3], cst().ou[c.id + k] || r.u, 'data-ou="' + k + '"')) +
          '</div>'
        : '<div class="qr"><input id="cv_' +
          k +
          '" data-cv="' +
          k +
          '" value="' +
          esc(r.v) +
          '" inputmode="decimal" placeholder="' +
          (language() === 'en'
            ? 'enter ' + translateText(v[1]).toLowerCase()
            : 'nhập ' + v[1].toLowerCase()) +
          '">' +
          (v[3] === 'none' || v[3] === 'pct'
            ? '<select data-menu="1" disabled><option>' +
              (v[3] === 'pct' ? '%' : '—') +
              '</option></select>'
            : unitSel(v[3], r.u, 'data-cu="' + k + '"')) +
          '</div>') +
      (v[3] === 'mm' && !isT
        ? '<input ' +
          iptClass('mono fm') +
          ' data-fm="' +
          k +
          '" placeholder="hoặc công thức, VD: NaCl" aria-label="Công thức hóa học">'
        : '') +
      '</div>';
  });
  return h + '</div><div class="cres" id="cres"></div></div>';
}
function runCalc() {
  if (route.v !== 'calc' || !$('cres')) return;
  var c = C_(route.id);
  if (c.custom) {
    (<Record<string, () => void>>{ ph: phRun, bal: balRun, mmass: mmRun, unit: unitRun })[c.id]();
    return;
  }
  var t = ctarget(c),
    vs = c.v!,
    sv = c.s!,
    x: Vals = {},
    miss: string[] = [];
  vs.forEach(function (v) {
    if (v[0] === t) return;
    var r = cval(c, v[0]),
      n = num(r.v);
    if (n == null) miss.push(v[2]);
    else x[v[0]] = v[3] === 'none' || v[3] === 'pct' ? n : toB(n, v[3], r.u);
  });
  var tv = vs.find(function (v) {
      return v[0] === t;
    })!,
    out = $('cOut'),
    res = $('cres'),
    stp = $('steps');
  if (!out || !stp) return;
  if (miss.length) {
    out.innerHTML = '—';
    res.innerHTML =
      '<div class="need">' + iconSvg('help') + 'Cần nhập: ' + miss.join(', ') + '</div>';
    stp.innerHTML = '<p class="mt">Nhập đủ dữ kiện để xem lời giải.</p>';
    return;
  }
  var y = sv[t][1](x);
  if (
    !isFinite(y) ||
    (tv[3] !== 'none' && tv[3] !== 'temp' && y < 0) ||
    (tv[3] === 'temp' && y < 0)
  ) {
    out.innerHTML = '—';
    res.innerHTML =
      '<div class="need err2">Không tính được với các giá trị này (chia cho 0 hoặc kết quả âm).</div>';
    stp.innerHTML = '';
    return;
  }
  var ou = tv[3] === 'none' || tv[3] === 'pct' ? '' : cst().ou[c.id + t] || cval(c, t).u,
    shown = ou ? frB(y, tv[3], ou) : y;
  out.innerHTML = sci(shown);
  var bu = function (k: string) {
    var d = vs.find(function (v) {
      return v[0] === k;
    })![3];
    return d === 'none' || d === 'pct' ? '' : ' ' + DIM[d].b;
  };
  var ex = sv[t][0],
    sym = ex.replace(/\{(\w+)\}/g, function (m, k) {
      return vs.find(function (v) {
        return v[0] === k;
      })![2];
    }),
    sub = ex
      .replace(/\{(\w+)\}/g, function (m, k) {
        return '<b>' + sci(x[k]) + '</b>' + bu(k);
      })
      .replace(/R/g, '<b>0.082057</b>');
  stp.innerHTML =
    '<ol><li><span>Công thức</span><div class="m">' +
    c.eq +
    '</div></li><li><span>Biến đổi</span><div class="m">' +
    tv[2] +
    ' = ' +
    sym +
    '</div></li><li><span>Đổi về đơn vị chuẩn & thay số</span><div class="m">' +
    tv[2] +
    ' = ' +
    sub +
    '</div></li><li><span>Kết quả</span><div class="m hl">' +
    tv[2] +
    ' = ' +
    sci(y) +
    bu(t) +
    (ou && ou !== DIM[tv[3]].b ? ' = ' + sci(shown) + ' ' + ou : '') +
    '</div></li></ol>';
  var other =
    tv[3] !== 'none' && tv[3] !== 'pct'
      ? Object.keys(DIM[tv[3]].u)
          .filter(function (u) {
            return u !== ou;
          })
          .slice(0, 4)
          .map(function (u) {
            return '<span>' + sci(frB(y, tv[3], u)) + ' ' + u + '</span>';
          })
          .join('')
      : '';
  var ext = c.extra ? c.extra(x, t) : '';
  x[t] = y;
  if (c.extra) ext = c.extra(x, t) || '';
  res.innerHTML =
    '<div class="big-r"><span class="tagm">' +
    tv[1] +
    '</span><b>' +
    sci(shown) +
    '<em>' +
    (ou || (tv[3] === 'pct' ? '%' : '')) +
    '</em></b>' +
    (other ? '<div class="alt">' + other + '</div>' : '') +
    '</div>' +
    (ext ? '<div class="hint">' + ext + '</div>' : '') +
    '<button ' +
    btnClass(['sm']) +
    ' data-act="saveHist">' +
    iconSvg('save') +
    'Lưu kết quả</button>';
  res.dataset.r = String(tv[2]).replace(/<[^>]+>/g, '') + ' = ' + sciT(shown) + ' ' + (ou || '');
}

function calcAll() {
  runCalc();
}
function calcEvents(e: Event) {
  var t = e.target as HTMLInputElement,
    c = C_(route.id);
  if (!document.body.contains(t)) return true;
  if (t.dataset.cv) {
    cval(c, t.dataset.cv).v = t.value;
    save();
    runCalc();
    return true;
  }
  if (t.dataset.cu) {
    cval(c, t.dataset.cu).u = t.value;
    save();
    runCalc();
    return true;
  }
  if (t.dataset.ou) {
    cst().ou[c.id + t.dataset.ou] = t.value;
    save();
    runCalc();
    return true;
  }
  if (t.dataset.fm !== undefined) {
    try {
      var cc = parseF(t.value),
        M = 0;
      Object.keys(cc).forEach(function (k) {
        M += ATOM[k] * cc[k];
      });
      if (M > 0) {
        var k = t.dataset.fm;
        cval(c, k).v = fmt(M, 3);
        cval(c, k).u = 'g/mol';
        var inp = $('cv_' + k);
        inp.value = fmt(M, 3);
        inp.nextElementSibling.value = 'g/mol';
        t.classList.remove('bad');
        save();
        runCalc();
      }
    } catch (err) {
      t.classList.toggle('bad', !!t.value);
    }
    return true;
  }
  if (t.dataset.ph) {
    phState()[t.dataset.ph] = t.value;
    if (t.dataset.ph === 'pH') phState().H = '';
    if (t.dataset.ph === 'H') phState().pH = '';
    save();
    runCalc();
    return true;
  }
  if (t.dataset.bal !== undefined) {
    balState().eq = t.value;
    save();
    runCalc();
    return true;
  }
  if (t.dataset.mm !== undefined) {
    cst().mm = t.value;
    save();
    runCalc();
    return true;
  }
  if (t.dataset.uc) {
    ucState()[t.dataset.uc] = t.value;
    save();
    runCalc();
    return true;
  }
  return false;
}

export { C_, cst, phState, balState, ucState, cval, ctarget, vCalc, unitSel, runCalc, calcEvents };
