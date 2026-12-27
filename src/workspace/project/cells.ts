import { resultRows } from '../../lib/result-fields';
import type { TrialStep } from '../../lib/workspace-types';
import { esc, ext } from '../core/util';
import { STORE } from '../core/state';
import { COND, U } from '../core/constants';
function detailLines(d: unknown) {
  return String(d || '')
    .split(/\n+/)
    .map(function (x) {
      return x.trim().replace(/^([-•*·]|\(?[a-z0-9]{1,2}[.)])\s+/i, '');
    })
    .filter(Boolean);
}
function stepGuide(pst: { detail?: string } | null | undefined) {
  var L = pst ? detailLines(pst.detail) : [];
  if (!L.length) return '';
  return (
    '<details class="pdesc"' +
    (L.length <= 3 ? ' open' : '') +
    '><summary>Cách thực hiện<i> · ' +
    L.length +
    ' thao tác</i></summary><ol>' +
    L.map(function (x) {
      return '<li>' + esc(x) + '</li>';
    }).join('') +
    '</ol></details>'
  );
}
function procCell(st: TrialStep, pst?: any) {
  var f = st.procFile;
  return (
    '<div class="pw">' +
    stepGuide(pst) +
    (f
      ? '<div class="fchip"><span class="ex">' +
        esc(ext(f.name)) +
        '</span><a href="' +
        esc(STORE.url(f.id)) +
        '" title="Tải tệp">' +
        esc(f.name) +
        '</a><button data-act="rmProcFile" data-step="' +
        esc(st.id) +
        '" aria-label="Gỡ tệp">×</button></div>'
      : '') +
    '<textarea class="ta" aria-label="Cách làm" data-step="' +
    esc(st.id) +
    '" data-path="procText">' +
    esc(st.procText) +
    '</textarea></div>'
  );
}
/**
 * A unit picker as select-menu.ts leaves it: hidden select, then its button. The table has hundreds of these, so
 * only the chosen unit is drawn; select-menu.ts fills in the rest from data-options when the list is opened.
 * `step` and `path` are already escaped.
 */
function unitSelect(
  step: string,
  path: string,
  label: string,
  list: string[],
  value: string | null | undefined,
) {
  // Without a match the browser shows the first option.
  const shown = value != null && list.includes(value) ? value : list[0];
  return (
    '<select class="cmu" data-menu="1" data-step="' +
    step +
    '" data-path="' +
    path +
    '" aria-label="' +
    label +
    '" data-options="' +
    esc(list.join('|')) +
    '" style="display:none" tabindex="-1" aria-hidden="true"><option value="' +
    esc(shown) +
    '" selected>' +
    esc(shown) +
    '</option></select><button type="button" class="cmu sm-btn" aria-label="' +
    label +
    '" aria-haspopup="menu" aria-expanded="false"><span class="sm-txt">' +
    esc(shown) +
    '</span></button>'
  );
}
function concSum(st: TrialStep, aligned?: boolean) {
  var c = st.cond || {},
    conc: [string, string, string][] = [];
  /* Full table: one editable row per chemical, same grid as the chemical column. An empty value means "no concentration"; it is never stored as 0. */
  if (aligned)
    return (
      '<div class="chm cch">' +
      st.chems
        .map(function (ch, k) {
          var x = (c.conc && c.conc[ch.id]) || {},
            nm = ch.name || 'Hóa chất ' + (k + 1),
            sa = esc(st.id),
            pa = 'cond.conc.' + esc(ch.id);
          return (
            '<div class="cmr ccr"><input value="' +
            esc(x.v || '') +
            '" placeholder=" " inputmode="decimal" autocomplete="off" data-step="' +
            sa +
            '" data-path="' +
            pa +
            '.v" aria-label="Nồng độ ' +
            esc(nm) +
            '">' +
            unitSelect(sa, pa + '.u', 'Đơn vị nồng độ', U.conc, x.u || 'M') +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  st.chems.forEach(function (ch, k) {
    var x = c.conc && c.conc[ch.id];
    if (x && x.v !== '' && x.v != null)
      conc.push([ch.name || 'Hóa chất ' + (k + 1), x.v, x.u || 'M']);
  });
  var btn =
    '<button class="pbtn" data-act="cond" data-step="' +
    esc(st.id) +
    '" title="' +
    (conc.length ? 'Sửa nồng độ' : 'Thêm nồng độ') +
    '" aria-label="' +
    (conc.length ? 'Sửa nồng độ' : 'Thêm nồng độ') +
    '">' +
    (conc.length
      ? '<svg class="i"><use href="#i-edit"/></svg>'
      : '<svg class="i"><use href="#i-plus"/></svg>') +
    '</button>';
  if (!conc.length) return '<div class="pcard empty">' + btn + '</div>';
  return (
    '<div class="pcard"><div class="plist">' +
    conc
      .map(function (r) {
        return (
          '<div><span title="' +
          esc(r[0]) +
          '">' +
          esc(r[0]) +
          '</span><b>' +
          esc(r[1]) +
          ' <em>' +
          esc(r[2]) +
          '</em></b></div>'
        );
      })
      .join('') +
    '</div>' +
    btn +
    '</div>'
  );
}
var DEFU: Record<string, string> = { temp: '°C', time: 'min', pres: 'atm' };
/* Read view of a conditions or results cell: one row per value, framed like a field. The whole frame is the edit button; the pencil shows on hover or focus. */
function pline(act: string, id: string, label: string, rows: string[][]) {
  var txt = rows
    .map(function (r) {
      return r[0] + ': ' + r[1];
    })
    .join(', ');
  return (
    '<button type="button" class="pline" data-act="' +
    act +
    '" data-step="' +
    esc(id) +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    ': ' +
    esc(txt) +
    '"><svg class="i"><use href="#i-edit"/></svg><span class="plt">' +
    rows
      .map(function (r) {
        return '<span class="plr"><span>' + esc(r[0]) + '</span>' + esc(r[1]) + '</span>';
      })
      .join('') +
    '</span></button>'
  );
}
function condSum(st: TrialStep) {
  var c = st.cond || {},
    env: [string, string, unknown, string][] = [];
  COND.forEach(function (k) {
    var v = k[0] === 'pH' ? c.pH : c[k[0]] && c[k[0]].v;
    if (v !== undefined && v !== '' && v != null)
      env.push([
        k[1],
        k[3],
        v,
        k[0] === 'pH' ? '' : k[2] === '%' || k[2] === 'rpm' ? k[2] : c[k[0]].u || DEFU[k[0]],
      ]);
  });
  var btn =
    '<button class="pbtn" data-act="cond" data-step="' +
    esc(st.id) +
    '" title="' +
    (env.length ? 'Sửa điều kiện' : 'Thêm điều kiện') +
    '" aria-label="' +
    (env.length ? 'Sửa điều kiện' : 'Thêm điều kiện') +
    '">' +
    (env.length
      ? '<svg class="i"><use href="#i-edit"/></svg>'
      : '<svg class="i"><use href="#i-plus"/></svg>') +
    '</button>';
  if (!env.length) return '<div class="pcard empty">' + btn + '</div>';
  return pline(
    'cond',
    st.id,
    'Sửa điều kiện',
    env.map(function (r) {
      return [r[0], r[2] + (r[3] ? ' ' + r[3] : '')];
    }),
  );
}
function resSum(st: TrialStep) {
  const rows = resultRows(st.res)
    .sort((a, b) => Number(b.key === 'yield') - Number(a.key === 'yield'))
    .map((r) => [
      r.key === 'm0' ? 'Ban đầu' : r.key === 'm1' ? 'Sau phản ứng' : r.label,
      r.value + (r.unit ? ' ' + r.unit : ''),
    ]);
  const has = rows.length > 0;
  var btn =
    '<button class="pbtn" data-act="res" data-step="' +
    esc(st.id) +
    '" title="' +
    (has ? 'Sửa kết quả' : 'Thêm kết quả') +
    '" aria-label="' +
    (has ? 'Sửa kết quả' : 'Thêm kết quả') +
    '">' +
    (has
      ? '<svg class="i"><use href="#i-edit"/></svg>'
      : '<svg class="i"><use href="#i-plus"/></svg>') +
    '</button>';
  if (!has) return '<div class="pcard empty">' + btn + '</div>';
  return pline('res', st.id, 'Sửa kết quả', rows);
}
function imgCell(st: TrialStep) {
  return (
    (st.images.length
      ? '<div class="imgs">' +
        st.images
          .map(function (im, k) {
            return (
              '<div class="th" data-act="view" data-step="' +
              esc(st.id) +
              '" data-k="' +
              k +
              '" title="' +
              esc(im.name) +
              '">' +
              (im.src
                ? '<img src="' + esc(im.src) + '" alt="' + esc(im.name) + '">'
                : '<span class="fx">' + esc(ext(im.name)) + '</span>') +
              '<button data-act="rmImg" data-step="' +
              esc(st.id) +
              '" data-k="' +
              k +
              '" aria-label="Xóa">×</button></div>'
            );
          })
          .join('') +
        '</div>'
      : '') +
    '<button class="fbtn" data-act="addImg" data-step="' +
    esc(st.id) +
    '" title="Thêm ảnh hoặc tệp" aria-label="Thêm ảnh hoặc tệp"><svg class="i"><use href="#i-img"/></svg>Ảnh</button>'
  );
}

export { detailLines, procCell, unitSelect, concSum, condSum, resSum, imgCell };
