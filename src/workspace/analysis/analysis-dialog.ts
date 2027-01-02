/** Dialogs of analysis results: upload a new result (linked to an experiment or not) and the results of one step. */
import { iconSvg } from '../../ui/icon';
import { iptClass, selClass } from '../../ui/field';
import { btnClass, xClass } from '../../ui/button';
import { all, findP, findStep, touch } from '../core/tree';
import { STORE, save } from '../core/state';
import { esc, today } from '../core/util';
import { go } from '../core/route';
import { toast } from '../core/feedback';
import { closeDlg, dhead, openDlg } from '../dialogs/dialogs';
import { render } from '../core/render';
import {
  baseName,
  canEditAnalysis,
  findSampleOf,
  guessType,
  linkText,
  newAnalysis,
  projectPath,
  sampleOptionsHtml,
  stepOptionsHtml,
  typeLabel,
} from './analysis';
import { fillTypes, loadTypes, offeredTypes, typeOptions } from './analysis-types';
import { typeAttr } from '../../lib/lab-catalog';
import { translateText } from '../../lib/i18n';

const MAX_BYTES = 20 * 1024 * 1024;
export type NewInit = { pid?: string; sid?: string; stepId?: string; fixed?: boolean };
let init: NewInit = {};

const $i = (id: string) => document.getElementById(id) as HTMLInputElement;
const opt = (v: string, label: string, sel = false) =>
  '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>';
const field = (label: string, control: string) =>
  '<div class="fr"><label>' + label + '</label>' + control + '</div>';

/** Fill the sample and step lists for the chosen project. A project without samples can only take a result with no experiment. */
function syncProject(): void {
  const p = findP($i('anNp').value),
    has = !!(p && p.samples && p.samples.length);
  const mode = document.querySelector<HTMLInputElement>('input[name="anMode"][value="link"]')!;
  mode.disabled = !has;
  if (!has)
    document.querySelector<HTMLInputElement>('input[name="anMode"][value="none"]')!.checked = true;
  $i('anNs').innerHTML = sampleOptionsHtml(p, init.sid);
  syncSample();
  syncMode();
}
function syncSample(): void {
  const p = findP($i('anNp').value),
    sample = p && (p.samples || []).find((s: any) => s.id === $i('anNs').value);
  $i('anNst').innerHTML = stepOptionsHtml(p, sample);
  if (init.stepId) $i('anNst').value = init.stepId;
}
function syncMode(): void {
  const link = document.querySelector<HTMLInputElement>(
    'input[name="anMode"][value="link"]',
  )!.checked;
  const box = document.getElementById('anLinkBox')!;
  box.hidden = !link;
}

export function newDlg(from: NewInit = {}): void {
  const projects = all().filter(canEditAnalysis);
  if (!projects.length) {
    toast('Không có dự án nào cho phép thêm kết quả');
    return;
  }
  init = from;
  const pid = from.pid && projects.some((p) => p.id === from.pid) ? from.pid : projects[0].id;
  const linked = !!from.sid,
    fixed = !!from.fixed;
  openDlg(
    dhead('Kết quả phân tích', 'Tải kết quả lên') +
      '<div class="db">' +
      '<div class="fs"><small>Thuộc thí nghiệm nào?</small>' +
      '<label class="an-radio"><input type="radio" name="anMode" value="link"' +
      (linked || !from.pid ? ' checked' : '') +
      (fixed ? ' disabled' : '') +
      '> Gắn với một thí nghiệm (mẫu, bước)</label>' +
      '<label class="an-radio"><input type="radio" name="anMode" value="none"' +
      (!linked && from.pid ? ' checked' : '') +
      (fixed ? ' disabled' : '') +
      '> Không thuộc thí nghiệm nào (ví dụ thí nghiệm cũ trước đó)</label>' +
      field(
        'Dự án',
        '<select data-menu="1" ' +
          selClass() +
          ' id="anNp"' +
          (fixed ? ' disabled' : '') +
          '>' +
          projects.map((p) => opt(p.id, projectPath(p), p.id === pid)).join('') +
          '</select>',
      ) +
      '<div id="anLinkBox">' +
      field(
        'Mẫu (theo quy trình)',
        '<select data-menu="1" ' +
          selClass() +
          ' id="anNs"' +
          (fixed ? ' disabled' : '') +
          '></select>',
      ) +
      field(
        'Bước',
        '<select data-menu="1" ' +
          selClass() +
          ' id="anNst"' +
          (fixed ? ' disabled' : '') +
          '></select>',
      ) +
      '</div>' +
      '<div class="hint">Dự án luôn cần chọn để biết ai được xem tệp. Kết quả không gắn thí nghiệm vẫn nằm trong danh sách chung và có thể gắn thêm sau.</div></div>' +
      '<div class="fs"><small>Kết quả</small>' +
      field(
        'Tệp gốc (PDF, ảnh, dữ liệu máy đo)',
        '<input ' + iptClass() + ' id="anFiles" type="file" multiple>',
      ) +
      field(
        'Loại phép đo',
        '<select data-menu="1" ' +
          selClass() +
          ' id="anNtype">' +
          typeOptions('Khác') +
          '</select>',
      ) +
      field(
        'Tên kết quả',
        '<input ' +
          iptClass() +
          ' id="anNtitle" maxlength="300" placeholder="Để trống sẽ lấy theo tên tệp">',
      ) +
      field(
        'Ngày đo',
        '<input ' + iptClass() + ' id="anNdate" type="date" value="' + today(0) + '">',
      ) +
      '</div></div>' +
      '<div class="df"><button ' +
      btnClass() +
      ' data-act="close">Hủy</button><button ' +
      btnClass(['pri']) +
      ' data-an="create" data-an-keep>Tải lên</button></div>',
  );
  syncProject();
  void loadTypes().then(() => {
    const list = document.getElementById('anNtype') as HTMLSelectElement | null;
    if (list) fillTypes(list);
  });
  $i('anNp').onchange = () => {
    init = { ...init, sid: undefined, stepId: undefined };
    syncProject();
  };
  $i('anNs').onchange = () => {
    init = { ...init, stepId: undefined };
    syncSample();
  };
  document.querySelectorAll<HTMLInputElement>('input[name="anMode"]').forEach((r) => {
    r.onchange = syncMode;
  });
  $i('anFiles').onchange = () => {
    const files = Array.from($i('anFiles').files || []);
    if (files.length && $i('anNtype').value === 'Khác') {
      const guess = guessType(files[0].name);
      if (offeredTypes().includes(guess)) $i('anNtype').value = guess;
    }
    $i('anNtype').dispatchEvent(new Event('change'));
  };
}

/** Upload the files and create the result. Nothing is stored when any upload fails. */
export async function createFromDlg(btn: HTMLButtonElement): Promise<void> {
  const files = Array.from($i('anFiles').files || []);
  if (!files.length) {
    toast('Chọn ít nhất một tệp kết quả');
    return;
  }
  if (files.some((f) => f.size > MAX_BYTES)) {
    toast('Mỗi tệp tối đa 20 MB');
    return;
  }
  const pid = $i('anNp').value,
    linkMode = document.querySelector<HTMLInputElement>(
      'input[name="anMode"][value="link"]',
    )!.checked;
  const sid = $i('anNs').value,
    stepId = $i('anNst').value,
    type = $i('anNtype').value;
  const title = $i('anNtitle').value.trim() || baseName(files[0].name),
    date = $i('anNdate').value || today(0);
  btn.disabled = true;
  const results = await Promise.allSettled(files.map((f) => STORE.upload(f)));
  const records = results
    .filter((r) => r.status === 'fulfilled')
    .map((r) => (r as PromiseFulfilledResult<any>).value);
  const p = findP(pid);
  if (results.some((r) => r.status === 'rejected') || !p || !canEditAnalysis(p)) {
    await Promise.all(records.map((r) => STORE.remove(r.id).catch(() => null)));
    btn.disabled = false;
    toast('Tải lên thất bại, chưa lưu kết quả nào');
    return;
  }
  const links = linkMode && sid ? [stepId ? { sid, stepId } : { sid }] : [];
  const a = newAnalysis(p, {
    type,
    title,
    date,
    files: records.map((r) => ({ id: r.id, name: r.name, size: r.size })),
    links,
  });
  touch(p);
  save();
  closeDlg();
  go('analysis', a.id);
  toast('Đã lưu kết quả phân tích');
}

/* ---------- results of one sample, per process step ---------- */
let sampleId = '';
function sampleOf(): { p: any; s: any } | null {
  const f = findSampleOf(sampleId);
  return f;
}
export function sampleDlg(id?: string): void {
  if (id) sampleId = id;
  const f = sampleOf();
  if (!f) return;
  const can = canEditAnalysis(f.p),
    mine = (a: any) => (a.links || []).filter((l: any) => l.sid === f.s.id);
  const list = (f.p.analyses || []).filter((a: any) => mine(a).length);
  const free = (f.p.analyses || []).filter((a: any) => !list.includes(a));
  const proc = ((f.p.processes || []).find((x: any) => x.id === f.s.processId) || {}).name;
  openDlg(
    dhead(
      'Kết quả phân tích · ' + esc(f.s.code) + (proc ? ' · ' + esc(proc) : ''),
      'Kết quả của mẫu này',
    ) +
      '<div class="db">' +
      '<div class="an-dl">' +
      (list
        .map(
          (a: any) =>
            '<div class="an-dlr"><button type="button" ' +
            btnClass(['sm']) +
            ' data-an="open" data-aid="' +
            esc(a.id) +
            '" data-an-keep><b' +
            typeAttr(a.type, a.other) +
            '>' +
            esc(typeLabel(a)) +
            '</b> ' +
            esc(a.title || 'Chưa đặt tên') +
            ' <small>' +
            esc(
              mine(a)
                .map((l: any) => linkText(f.p, l).split(' · ').slice(-2).join(' · '))
                .join(', '),
            ) +
            '</small></button>' +
            (can
              ? '<button type="button" ' +
                xClass() +
                ' data-an="smUnlink" data-aid="' +
                esc(a.id) +
                '" aria-label="Gỡ khỏi mẫu">×</button>'
              : '') +
            '</div>',
        )
        .join('') || '<div class="hint">Mẫu này chưa có kết quả.</div>') +
      '</div>' +
      (can
        ? '<div class="fs"><small>Gắn vào bước nào của quy trình?</small><div class="an-add"><select data-menu="1" ' +
          selClass() +
          ' id="anSst">' +
          stepOptionsHtml(f.p, f.s) +
          '</select></div>' +
          (free.length
            ? '<div class="an-add"><select data-menu="1" ' +
              selClass() +
              ' id="anAtt">' +
              free
                .map(
                  (a: any) =>
                    '<option value="' +
                    esc(a.id) +
                    '"' +
                    typeAttr(a.type, a.other) +
                    '>' +
                    esc(typeLabel(a) + ' · ' + (a.title || translateText('Chưa đặt tên'))) +
                    '</option>',
                )
                .join('') +
              '</select><button type="button" ' +
              btnClass(['sm']) +
              ' data-an="smAttach">' +
              iconSvg('plus') +
              'Gắn kết quả đã có</button></div>'
            : '') +
          '</div>'
        : '') +
      '</div>' +
      '<div class="df"><button ' +
      btnClass() +
      ' data-act="close">Đóng</button>' +
      (can
        ? '<button ' +
          btnClass(['pri']) +
          ' data-an="smNew">' +
          iconSvg('upload') +
          'Tải kết quả mới</button>'
        : '') +
      '</div>',
  );
}
export function sampleLink(aid: string, attach: boolean): void {
  const f = sampleOf();
  if (!f || !canEditAnalysis(f.p)) return;
  const a = (f.p.analyses || []).find((x: any) => x.id === aid);
  if (!a) return;
  if (attach) {
    const stepId = $i('anSst').value,
      dup = (a.links || []).some((l: any) => l.sid === f.s.id && (l.stepId || '') === stepId);
    if (!dup) a.links = (a.links || []).concat(stepId ? { sid: f.s.id, stepId } : { sid: f.s.id });
  } else a.links = (a.links || []).filter((l: any) => l.sid !== f.s.id);
  touch(f.p);
  save();
  render();
  sampleDlg();
}
export function sampleNew(): void {
  const f = sampleOf();
  const stepId = f ? $i('anSst').value : '';
  if (f) newDlg({ pid: f.p.id, sid: f.s.id, stepId: stepId || undefined, fixed: true });
}
