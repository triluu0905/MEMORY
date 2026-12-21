import { openContextMenu } from '../../ui/context-menu';
import type { MenuItem } from '../../ui/context-menu';
import { findSample } from '../core/tree';
import { route } from '../core/route';
import { hasClip } from './sample-clip';
import { trialProgress } from '../../lib/trial-progress';
/* ---------- sample and step context menus (right-click or ⋯ button) ---------- */
function rowStepId(tr: HTMLElement | null): string | undefined {
  var e = tr && tr.querySelector<HTMLElement>('[data-step]');
  return e ? e.dataset.step : undefined;
}
function sampleMenuItems(sid: string, stepId?: string): MenuItem[] {
  var f = findSample(sid);
  if (!f) return [];
  var canSkip = !!stepId && trialProgress([f.s]).total > 1;
  return [
    { label: 'Lịch sử', icon: 'i-history', act: 'sampleHistory', data: { sample: sid } },
    { label: 'Kết quả phân tích', icon: 'i-atom', act: 'sampleAnalysis', data: { sample: sid } },
    { label: 'Sao chép mẫu', icon: 'i-copy', act: 'copyCode', data: { sample: sid } },
    ...(hasClip()
      ? [{ label: 'Dán bên dưới', icon: 'i-paste', act: 'pasteSample', data: { sample: sid } }]
      : []),
    { separator: true },
    ...(canSkip && stepId
      ? [{ label: 'Bỏ mẫu khỏi bước này', icon: 'i-x', act: 'skipStep', data: { step: stepId } }]
      : []),
    {
      label: 'Xóa mẫu ở mọi bước',
      icon: 'i-trash',
      act: 'delSample',
      data: { sample: sid },
      danger: true,
    },
  ];
}
/* Clipboard write with a fallback for pages without clipboard permission. */
function copyText(text: string): Promise<boolean> {
  function legacy() {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {}
    ta.remove();
    return ok;
  }
  if (navigator.clipboard && navigator.clipboard.writeText)
    return navigator.clipboard.writeText(text).then(
      function () {
        return true;
      },
      function () {
        return legacy();
      },
    );
  return Promise.resolve(legacy());
}
function showRowMenu(
  sid: string,
  items: MenuItem[],
  x: number,
  y: number,
  opener: HTMLElement | null,
  stepId?: string,
  row?: HTMLElement | null,
) {
  var tr0 = row || (opener && opener.closest<HTMLElement>('tr[data-sid]')),
    rows: HTMLElement[] = tr0
      ? [tr0]
      : Array.prototype.slice.call(
          document.querySelectorAll<HTMLElement>('tr[data-sid="' + sid + '"]'),
        );
  if (!items.length) return;
  rows.forEach(function (r) {
    r.classList.add('ctx');
  });
  openContextMenu(items, x, y, {
    opener: opener,
    onClose: function () {
      rows.forEach(function (r) {
        r.classList.remove('ctx');
      });
    },
  });
}
document.addEventListener('contextmenu', function (e) {
  var t = e.target as HTMLElement;
  if (route.v !== 'project' || !t.closest) return;
  var tr = t.closest<HTMLElement>('table.lab tr[data-sid]');
  if (!tr) return;
  if (t.closest('input,textarea,select,button,a,label'))
    return; /* keep the native menu for text fields */
  var sid = tr.dataset.sid!; /* the selector above requires data-sid */
  if (t.closest('td.no')) {
    e.preventDefault();
    showRowMenu(
      sid,
      sampleMenuItems(sid, rowStepId(tr)),
      e.clientX,
      e.clientY,
      null,
      undefined,
      tr,
    );
    return;
  }
});

export { rowStepId, sampleMenuItems, copyText, showRowMenu };
