import { RESULT_FIELDS, type ResultValue } from '../../lib/result-fields';
import type { TrialStep } from '../../lib/workspace-types';
import { $, MASSF, esc, fmt, isVol, num, opts } from '../core/util';
import { findStep, touch } from '../core/tree';
import { save } from '../core/state';
import { render } from '../core/render';
import { dhead, openDlg } from './dialogs';

/** Trial results use the shared select-menu enhancement and the existing workspace dialog. */
export function resDlg(id: string) {
  const f = findStep(id);
  if (!f) return;
  const st = f.st;
  st.res ||= {};
  const idx = f.s.steps.indexOf(st) + 1;
  openDlg(
    dhead('Kết quả · ' + esc(f.s.code) + ' / bước ' + idx, 'Kết quả thí nghiệm') +
      '<div class="db" data-result-body></div>' +
      '<div class="df"><button class="btn" data-act="clearRes" data-step="' +
      esc(id) +
      '">Xóa hết</button><button class="btn pri" data-act="close">Xong</button></div>',
    () => {
      touch(f.p);
      save();
      render();
    },
  );
  const body = document.querySelector<HTMLElement>('#dlg [data-result-body]')!;
  const persist = () => {
    st.upd = Date.now();
    touch(f.p);
    save();
  };
  const removeButton = (key: string) =>
    '<button type="button" class="btn sm icon" data-result-remove="' +
    esc(key) +
    '" title="Xóa kết quả" aria-label="Xóa kết quả"><svg class="i"><use href="#i-x"/></svg></button>';
  function valueInput(path: string, value: unknown, yieldField = false, labelId = '') {
    return (
      '<input' +
      (yieldField ? ' id="yIn"' : '') +
      ' data-step="' +
      esc(id) +
      '" data-path="res.' +
      path +
      '" value="' +
      esc(value ?? '') +
      '" inputmode="decimal"' +
      (labelId ? ' aria-labelledby="' + labelId + '"' : ' aria-label="Giá trị"') +
      ' autocomplete="off">'
    );
  }
  function paint() {
    const r = st.res;
    const hasRows =
      RESULT_FIELDS.some((field) => r[field.key] !== undefined) ||
      (Array.isArray(r.custom) && r.custom.length > 0);
    let html =
      '<label class="result-picker"><span>Kết quả</span><select class="ipt" data-menu="1" data-result-add aria-label="Chọn kết quả"><option value="">Chọn kết quả</option>' +
      RESULT_FIELDS.map(
        (field) =>
          '<option value="' +
          field.key +
          '"' +
          (r[field.key] !== undefined ? ' disabled' : '') +
          '>' +
          esc(field.label) +
          '</option>',
      ).join('') +
      '<option value="custom">Tùy chỉnh</option></select></label>' +
      (hasRows ? '<div class="fs">' : '');
    for (const field of RESULT_FIELDS) {
      if (r[field.key] === undefined) continue;
      const data = r[field.key] as ResultValue;
      const isYield = field.key === 'yield';
      const unit = data?.u ?? field.units[0];
      const units = field.units.includes(unit) ? field.units : [...field.units, unit];
      html +=
        '<div class="result-row"><div class="fr"><label id="result-label-' +
        field.key +
        '">' +
        esc(field.label) +
        '</label><div class="qr">' +
        valueInput(
          field.key + (isYield ? '' : '.v'),
          isYield ? r.yield : data?.v,
          isYield,
          'result-label-' + field.key,
        ) +
        (isYield
          ? '<span class="qu">%</span>'
          : '<select data-menu="1" data-step="' +
            esc(id) +
            '" data-path="res.' +
            field.key +
            '.u" aria-label="Đơn vị">' +
            opts(units, unit) +
            '</select>') +
        '</div></div>' +
        removeButton(field.key) +
        '</div>';
    }
    if (Array.isArray(r.custom))
      r.custom.forEach((data: ResultValue, i: number) => {
        const path = 'custom.' + i;
        html +=
          '<div class="result-row"><div class="result-custom"><label><span>Kết quả</span><input class="ipt" data-step="' +
          esc(id) +
          '" data-path="res.' +
          path +
          '.name" value="' +
          esc(data.name || '') +
          '" maxlength="200" aria-label="Kết quả tùy chỉnh"></label>' +
          '<label><span>Giá trị</span>' +
          valueInput(path + '.v', data.v) +
          '</label>' +
          '<label><span>Đơn vị</span><input class="ipt" data-step="' +
          esc(id) +
          '" data-path="res.' +
          path +
          '.u" value="' +
          esc(data.u || '') +
          '" maxlength="50" aria-label="Đơn vị tùy chỉnh"></label></div>' +
          removeButton(path) +
          '</div>';
      });
    if (hasRows) html += '</div>';
    if (r.yield !== undefined)
      html +=
        '<div class="calcy"><div><span class="tagm">Gợi ý · η = m₁ / m₀ × 100</span><div id="ySug"></div></div><button class="btn cy sm" data-act="applyY" data-step="' +
        esc(id) +
        '">Dùng giá trị</button></div>' +
        '<div class="hint">Với phản ứng tổng hợp, hãy nhập <b>m₀</b> là khối lượng lý thuyết của sản phẩm để η là hiệu suất thực tế.</div>';
    body.innerHTML = html;
    sugY(id);
  }
  body.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement;
    if (!target.matches('[data-result-add]') || !target.value) return;
    const key = target.value;
    if (key === 'custom') {
      (st.res.custom ||= []).push({ name: '', v: '', u: '' });
    } else {
      const field = RESULT_FIELDS.find((x) => x.key === key);
      if (!field || st.res[key] !== undefined) return;
      st.res[key] = key === 'yield' ? '' : { v: '', u: field.units[0] };
    }
    persist();
    paint();
    const path =
      key === 'custom'
        ? 'custom.' + (st.res.custom.length - 1) + '.name'
        : key + (key === 'yield' ? '' : '.v');
    body.querySelector<HTMLInputElement>('[data-path="res.' + path + '"]')?.focus();
  });
  body.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-result-remove]');
    if (!button) return;
    const key = button.dataset.resultRemove!;
    if (key.startsWith('custom.')) st.res.custom.splice(Number(key.split('.')[1]), 1);
    else delete st.res[key];
    persist();
    paint();
    // select-menu enhances asynchronously; restore focus to its button when ready.
    setTimeout(() => body.querySelector<HTMLButtonElement>('.result-picker .sm-btn')?.focus(), 0);
  });
  paint();
  setTimeout(() => body.querySelector<HTMLButtonElement>('.result-picker .sm-btn')?.focus(), 80);
}
function calcY(st: TrialStep): number | null {
  const r = st.res || {};
  const a = num(r.m0?.v),
    b = num(r.m1?.v);
  if (a == null || b == null || !a) return null;
  const ua = r.m0.u || 'g',
    ub = r.m1.u || 'g';
  if (isVol(ua) !== isVol(ub) || !MASSF[ua] || !MASSF[ub]) return null;
  return ((b * MASSF[ub]) / (a * MASSF[ua])) * 100;
}
export function sugY(id: string) {
  const el = $('ySug');
  if (!el) return;
  const f = findStep(id),
    y = f ? calcY(f.st) : null;
  el.textContent =
    y == null
      ? 'Nhập m₀ và m₁ cùng loại đơn vị (khối lượng hoặc thể tích).'
      : '≈ ' + fmt(y, 2) + ' %';
  el.dataset.v = y == null ? '' : fmt(y, 2);
}
