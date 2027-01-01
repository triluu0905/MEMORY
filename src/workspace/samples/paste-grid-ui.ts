// Paste a range from Excel into the sample table (specs/paste-grid). Preview dialog, apply through the same fields as hand input, one Undo.
import { btnClass } from '../../ui/button';
import { selClass } from '../../ui/field';
import { autoYield } from '../../lib/yield';
import { translateText as t } from '../../lib/i18n';
import { paCanEdit } from '../../access/project-access-ui';
import {
  FIELDS,
  LIMITS,
  guessColumns,
  headerSignature,
  looksLikeHeader,
  plan,
  type Layout,
  type Plan,
  type SampleSet,
} from '../../lib/paste-grid';
import {
  columnFieldId,
  fieldColumnId,
  pasteFields,
  restoreColumns,
  savedColumns,
  type ColumnId,
  type SavedColumns,
} from '../../lib/paste-fields';
import { isRange, parseGrid } from '../../lib/paste-text';
import { trialStepOf } from '../../lib/field-export';
import { isFieldId, setFieldValue } from '../../lib/step-fields';
import type { StepField } from '../../lib/workspace-types';
import { request } from '../../lib/api';
import { chem as newChem, logA, S, STORE, save } from '../core/state';
import { closeDlg, dhead, openDlg } from '../dialogs/dialogs';
import { pushUndo, toast } from '../core/feedback';
import { render } from '../core/render';
import { route } from '../core/route';
import { findP, touch, walk } from '../core/tree';
import { $, esc } from '../core/util';
import type { Chemical } from '../../chemicals/chemicals';

interface Row {
  sid: string;
  stepId: string;
  code: string;
  done: boolean;
}
interface State {
  pid: string;
  rows: Row[];
  at: number;
  chemAt: number;
  gi: number;
  raw: string[][];
  hasHeader: boolean;
  cols: ColumnId[];
  layout: Layout;
  sig: string;
  master: Chemical[];
}
let G: State | null = null;
let newSampleFn: ((p: any, k?: number) => any) | null = null;

const MAPS_KEY = () => 'memory.pasteMaps.v1.' + ((S.user && S.user.email) || '');
const FIELD_IDS = new Set<unknown>(FIELDS.map((f) => f.id));
interface Saved extends SavedColumns {
  sig: string;
  layout: Layout;
}
const isColumn = (c: unknown): c is ColumnId =>
  FIELD_IDS.has(c) || (typeof c === 'string' && c.startsWith('f:') && isFieldId(c.slice(2)));
const optionalTexts = (v: unknown): boolean =>
  v === undefined || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

function loadMaps(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(MAPS_KEY()) || '[]');
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x) =>
        x &&
        typeof x.sig === 'string' &&
        (x.layout === 'samples' || x.layout === 'trial') &&
        Array.isArray(x.cols) &&
        x.cols.length <= LIMITS.cols &&
        x.cols.every(isColumn) &&
        optionalTexts(x.head) &&
        optionalTexts(x.off),
    );
  } catch {
    return [];
  }
}
function saveMap(m: Saved): void {
  const list = loadMaps().filter((x) => x.sig !== m.sig);
  list.unshift(m);
  try {
    localStorage.setItem(MAPS_KEY(), JSON.stringify(list.slice(0, LIMITS.templates)));
  } catch {
    /* storage full or blocked: the mapping is just not remembered */
  }
}

function groupRows(tr: HTMLElement): { rows: Row[]; at: number; gi: number } | null {
  let first: Element = tr;
  while (first.previousElementSibling && !first.previousElementSibling.classList.contains('grp'))
    first = first.previousElementSibling;
  const rows: Row[] = [];
  let at = -1;
  for (
    let el: Element | null = first;
    el && !el.classList.contains('grp');
    el = el.nextElementSibling
  ) {
    const e = el as HTMLElement;
    if (!e.dataset.sid) continue;
    const stepEl = e.querySelector<HTMLElement>('[data-step]');
    const code = e.querySelector<HTMLInputElement>('input[data-sample]');
    if (!stepEl || !code) continue;
    if (e === tr) at = rows.length;
    rows.push({
      sid: e.dataset.sid,
      stepId: stepEl.dataset.step as string,
      code: code.value,
      done: e.classList.contains('done'),
    });
  }
  if (at < 0) return null;
  const grp = first.previousElementSibling as HTMLElement | null;
  const gi =
    grp && grp.querySelector<HTMLElement>('[data-k]')
      ? Number(grp.querySelector<HTMLElement>('[data-k]')!.dataset.k)
      : 0;
  return { rows, at, gi };
}

function usedCodes(): Set<string> {
  const codes = new Set<string>();
  walk(S.projects, (p: any) => {
    p.samples.forEach((s: any) => codes.add(s.code));
  });
  return codes;
}

/** Fields of the step pasted into. Read from the project each time: a field may change while the dialog is open. */
function targetFields(g: Pick<State, 'pid' | 'rows' | 'at' | 'gi'>): StepField[] {
  const p = findP(g.pid);
  const s = p && p.samples.find((x: any) => x.id === g.rows[g.at].sid);
  return p && s ? pasteFields(trialStepOf(p, s, g.gi)) : [];
}

const dataOf = (g: Pick<State, 'raw' | 'hasHeader'>) => (g.hasHeader ? g.raw.slice(1) : g.raw);

function guess(g: Omit<State, 'cols' | 'layout' | 'sig' | 'master'>, width: number): ColumnId[] {
  return guessColumns(g.hasHeader ? g.raw[0] : null, dataOf(g), width, targetFields(g));
}

function currentPlan(): Plan {
  const g = G as State;
  return plan({
    grid: dataOf(g),
    columns: g.cols,
    fields: targetFields(g),
    layout: g.layout,
    samples: g.rows.map((r) => ({ id: r.stepId, code: r.code, stepDone: r.done, chemCount: 0 })),
    startSample: g.at,
    startChem: g.chemAt,
    master: g.master,
    usedCodes: usedCodes(),
  });
}

const REASON: Record<string, string> = {
  number: 'không đọc được số',
  unit: 'đơn vị lạ',
  unreadable: 'không đọc được giá trị',
  done: 'bước đã xong, không ghi',
  'code-dup': 'mã mẫu đã có',
  'code-in-trial': 'cột Mã mẫu bị bỏ qua ở kiểu một lần thử',
  'too-long': 'dài hơn 40 ký tự, không ghi',
  'field-twice': 'trường này đã lấy từ cột khác',
  mixed: 'các dòng có giá trị khác nhau, lấy dòng đầu',
  'not-in-master': 'chưa có trong danh mục hóa chất, lưu như văn bản',
  assumed: '% hiểu là % v/v',
};
const LIMIT_MSG: Record<string, string> = {
  'limit-rows': 'Quá {0} dòng. Chia nhỏ rồi dán lại',
  'limit-cols': 'Quá {0} cột. Chia nhỏ rồi dán lại',
  'limit-chems': 'Quá {0} hóa chất trong một lần thử',
  'limit-new': 'Quá {0} mẫu mới trong một lần dán',
  'no-columns': 'Chọn ít nhất một cột để dán',
  'no-sample': 'Không có mẫu để dán vào',
};

/** The step's own fields in their own group: one may have the same name as a built-in column. */
function ownOptions(fields: StepField[], cur: ColumnId): string {
  if (!fields.length) return '';
  return (
    '<optgroup label="' +
    esc(t('Trường riêng')) +
    '">' +
    fields
      .map(
        (f) =>
          '<option translate="no" value="' +
          esc(fieldColumnId(f.id)) +
          '"' +
          (f.id === columnFieldId(cur) ? ' selected' : '') +
          '>' +
          esc(f.name + (f.unit ? ' (' + f.unit + ')' : '')) +
          '</option>',
      )
      .join('') +
    '</optgroup>'
  );
}

function fieldSelect(c: number, cur: ColumnId, fields: StepField[]): string {
  return (
    '<select data-menu="1" ' +
    selClass() +
    ' data-pgcol="' +
    c +
    '" aria-label="' +
    esc(t('Cột') + ' ' + (c + 1)) +
    '">' +
    FIELDS.map(
      (f) =>
        '<option value="' +
        f.id +
        '"' +
        (f.id === cur ? ' selected' : '') +
        '>' +
        esc(t(f.vi)) +
        '</option>',
    ).join('') +
    ownOptions(fields, cur) +
    '</select>'
  );
}

function body(): string {
  const g = G as State;
  const width = g.cols.length;
  const dataRows = dataOf(g);
  const fields = targetFields(g);
  const pr = currentPlan();
  let sum = '';
  if ('reason' in pr)
    sum =
      '<div class="pgsum err">' +
      esc(
        t(LIMIT_MSG[pr.reason]).replace(
          '{0}',
          String(
            pr.reason === 'limit-rows'
              ? LIMITS.rows
              : pr.reason === 'limit-cols'
                ? LIMITS.cols
                : pr.reason === 'limit-chems'
                  ? LIMITS.chems
                  : LIMITS.newSamples,
          ),
        ),
      ) +
      '</div>';
  else {
    const chemN =
      pr.existing.reduce((a, x) => a + x.set.chems.length, 0) +
      pr.created.reduce((a, x) => a + x.chems.length, 0);
    const parts = [
      g.layout === 'trial'
        ? t('1 lần thử')
        : t('{0} mẫu').replace('{0}', String(pr.existing.length)),
      chemN ? t('{0} hóa chất').replace('{0}', String(chemN)) : '',
      pr.created.length ? t('{0} mẫu mới').replace('{0}', String(pr.created.length)) : '',
    ].filter(Boolean);
    const sk = pr.skipped
      .slice(0, 40)
      .map(
        (s) =>
          '<li>' +
          esc(
            t('Dòng') +
              ' ' +
              (s.row + (g.hasHeader ? 1 : 0)) +
              ', ' +
              t('cột') +
              ' ' +
              s.col +
              ' “' +
              s.value.slice(0, 40) +
              '”: ' +
              t(REASON[s.reason] || s.reason),
          ) +
          '</li>',
      )
      .join('');
    sum =
      '<div class="pgsum"><b>' +
      esc(t('Sẽ ghi') + ': ' + (parts.join(', ') || t('chưa có gì'))) +
      '</b>' +
      (pr.skipped.length ? '<ul>' + sk + '</ul>' : '') +
      '</div>';
  }
  const head =
    '<tr>' +
    g.cols.map((_, c) => '<th>' + fieldSelect(c, g.cols[c], fields) + '</th>').join('') +
    '</tr>';
  const hdr = g.hasHeader
    ? '<tr>' +
      Array.from(
        { length: width },
        (_, c) => '<td class="pgh" translate="no">' + esc(g.raw[0][c] || '') + '</td>',
      ).join('') +
      '</tr>'
    : '';
  const rows = dataRows
    .slice(0, 8)
    .map(
      (r) =>
        '<tr>' +
        Array.from(
          { length: width },
          (_, c) =>
            '<td translate="no" title="' + esc(r[c] || '') + '">' + esc(r[c] || '') + '</td>',
        ).join('') +
        '</tr>',
    )
    .join('');
  const more =
    dataRows.length > 8
      ? '<div class="muted" style="margin-top:4px">' +
        esc(t('Hiện 8 trong {0} dòng').replace('{0}', String(dataRows.length))) +
        '</div>'
      : '';
  return (
    '<div class="pgopt"><label><input type="checkbox" data-pghdr' +
    (g.hasHeader ? ' checked' : '') +
    '>' +
    esc(t('Dòng đầu là tiêu đề')) +
    '</label>' +
    '<label><input type="radio" name="pglay" value="samples" data-pglay' +
    (g.layout === 'samples' ? ' checked' : '') +
    '>' +
    esc(t('Mỗi dòng một mẫu')) +
    '</label>' +
    '<label><input type="radio" name="pglay" value="trial" data-pglay' +
    (g.layout === 'trial' ? ' checked' : '') +
    '>' +
    esc(t('Một lần thử, mỗi dòng một hóa chất')) +
    '</label></div>' +
    '<div class="pgwrap"><table class="pgt"><thead>' +
    head +
    '</thead><tbody>' +
    hdr +
    rows +
    '</tbody></table></div>' +
    more +
    sum
  );
}

function paint(): void {
  const dlg = $('dlg');
  const b = dlg.querySelector('.db');
  if (b) b.innerHTML = body();
  const apply = dlg.querySelector('[data-pgapply]') as HTMLButtonElement | null;
  if (apply) {
    const pr = currentPlan();
    apply.disabled = 'reason' in pr || pr.touched === 0;
  }
}

function open(
  pid: string,
  grp: { rows: Row[]; at: number; gi: number },
  chemAt: number,
  text: string,
  master: Chemical[],
): void {
  const raw = parseGrid(text);
  const width = Math.min(Math.max(...raw.map((r) => r.length)), LIMITS.cols + 1);
  const at = { pid, rows: grp.rows, at: grp.at, gi: grp.gi, chemAt, raw };
  const fields = targetFields(at);
  const hasHeader = looksLikeHeader(raw[0], fields);
  const data = dataOf({ raw, hasHeader });
  const sig = hasHeader ? headerSignature(raw[0]) : '';
  const saved = sig ? loadMaps().find((m) => m.sig === sig) : undefined;
  let cols = guess({ ...at, hasHeader }, width);
  if (saved && saved.cols.length === width) cols = restoreColumns(saved, raw[0], cols, fields);
  let layout: Layout = saved
    ? saved.layout
    : cols.includes('code')
      ? 'samples'
      : cols.includes('chemName') && data.length > 1
        ? 'trial'
        : 'samples';
  if (cols.length > LIMITS.cols) cols = cols.slice(0, LIMITS.cols);
  G = { ...at, hasHeader, cols, layout, sig, master };
  openDlg(
    dhead(t('Dán từ Excel'), t('Ghép cột trước khi dán')) +
      '<div class="db"></div>' +
      '<div class="df"><button ' +
      btnClass() +
      ' data-pgcancel>' +
      esc(t('Hủy')) +
      '</button><button ' +
      btnClass(['pri']) +
      ' data-pgapply>' +
      esc(t('Dán vào bảng')) +
      '</button></div>',
    () => {
      G = null;
      $('scrim').classList.remove('pgwide');
    },
  );
  $('scrim').classList.add('pgwide');
  paint();
}

function setOf(p: any, st: any, set: SampleSet): void {
  set.chems.forEach((cs) => {
    while (st.chems.length <= cs.slot) st.chems.push(newChem('', '', 'g'));
    const c = st.chems[cs.slot];
    if (cs.name !== undefined) {
      c.name = cs.name;
      if (cs.masterId) c.masterId = cs.masterId;
      else delete c.masterId;
    }
    if (cs.amount !== undefined) c.amount = cs.amount;
    if (cs.unit !== undefined) c.unit = cs.unit;
    if (cs.conc) {
      st.cond.conc = st.cond.conc || {};
      st.cond.conc[c.id] = { v: cs.conc.v, u: cs.conc.u };
    }
  });
  Object.entries(set.cond).forEach(([k, v]) => {
    if (typeof v === 'string') st.cond[k] = v;
    else st.cond[k] = Object.assign({}, st.cond[k], v);
  });
  Object.entries(set.res).forEach(([k, v]) => {
    if (typeof v === 'string') st.res[k] = v;
    else st.res[k] = Object.assign({}, st.res[k], v);
  });
  // A pasted yield is the person's own number; pasted masses recalculate one the app wrote or left empty.
  if (set.res.yield !== undefined) delete st.res.yAuto;
  else if (set.res.m0 !== undefined || set.res.m1 !== undefined) autoYield(st.res);
  if (set.note !== undefined) st.note = set.note;
  Object.entries(set.values || {}).forEach(([id, text]) => setFieldValue(st, id, text));
  st.upd = Date.now();
  void p;
}

function apply(): void {
  const g = G as State;
  const pr = currentPlan();
  const p = findP(g.pid);
  if ('reason' in pr || !p) return;
  const snap: { sid: string; code: string; stepId: string; step: any }[] = [];
  const stepIdx = (s: any, id: string): number => s.steps.findIndex((x: any) => x.id === id);
  pr.existing.forEach(({ sampleId, set }) => {
    const row = g.rows.find((r) => r.stepId === sampleId);
    const s = row && p.samples.find((x: any) => x.id === row.sid);
    const k = s ? stepIdx(s, sampleId) : -1;
    if (!s || k < 0) return;
    snap.push({
      sid: s.id,
      code: s.code,
      stepId: sampleId,
      step: JSON.parse(JSON.stringify(s.steps[k])),
    });
    if (set.code !== undefined) s.code = set.code;
    setOf(p, s.steps[k], set);
  });
  const made: string[] = [];
  pr.created.forEach((set) => {
    const ns = newSampleFn!(p, g.gi);
    p.samples.push(ns);
    if (set.code !== undefined) ns.code = set.code;
    const st = ns.steps[g.gi] || ns.steps[0];
    if (st) setOf(p, st, set);
    made.push(ns.id);
  });
  if (g.sig && g.hasHeader)
    saveMap({
      sig: g.sig,
      layout: g.layout,
      ...savedColumns(
        g.cols,
        g.raw[0],
        guess(g, g.cols.length),
        loadMaps().find((m) => m.sig === g.sig),
      ),
    });
  touch(p);
  const n = pr.existing.length + pr.created.length;
  logA(
    t('Dán từ Excel') + ' <b>' + esc(String(n)) + '</b> ' + t('mẫu') + ' · ' + esc(p.name),
    p.id,
  );
  save();
  closeDlg();
  render();
  pushUndo(t('Đã dán') + ' ' + n + ' ' + t('mẫu'));
  if (pr.skipped.some((s) => s.level === 'skip')) toast(t('Một số ô không dán được'));
}

async function loadMaster(): Promise<Chemical[]> {
  try {
    const path = STORE.workspaceId
      ? '/chemicals?workspace=' + encodeURIComponent(STORE.workspaceId)
      : '/chemicals';
    return ((await request(path)) as { chemicals: Chemical[] }).chemicals;
  } catch {
    return [];
  }
}

export function installPasteGrid(newSample: (p: any, k?: number) => any): void {
  newSampleFn = newSample;
  document.addEventListener(
    'paste',
    (e) => {
      if (route.v !== 'project' || !route.id || STORE.role === 'viewer' || S.open.wsView === 'sum')
        return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!target || !target.closest('#view') || !/^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const tr = target.closest<HTMLElement>('tr[data-sid]');
      const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (!tr || !text || !isRange(text) || $('scrim').classList.contains('on')) return;
      const p = findP(route.id);
      if (!p || p.archived || !paCanEdit(p.id)) return;
      const grp = groupRows(tr);
      if (!grp) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      let chemAt = 0;
      const m = /^(?:chems\.(\d+)\.|cond\.conc\.([^.]+)\.)/.exec(
        (target as HTMLElement).dataset.path || '',
      );
      if (m) {
        if (m[1]) chemAt = Number(m[1]);
        else {
          const found = p.samples
            .flatMap((s: any) => s.steps)
            .find((x: any) => x.id === grp.rows[grp.at].stepId);
          const k = found ? found.chems.findIndex((c: any) => c.id === m[2]) : -1;
          if (k > 0) chemAt = k;
        }
      }
      void loadMaster().then((master) => open(p.id, grp, chemAt, text, master));
    },
    true,
  );
  document.addEventListener('change', (e) => {
    if (!G) return;
    const el = e.target as HTMLInputElement;
    if (!el.closest || !el.closest('#dlg')) return;
    if (el.dataset.pgcol !== undefined) G.cols[Number(el.dataset.pgcol)] = el.value as ColumnId;
    else if (el.dataset.pghdr !== undefined) {
      G.hasHeader = el.checked;
      G.cols = guess(G, G.cols.length);
      G.sig = G.hasHeader ? headerSignature(G.raw[0]) : '';
    } else if (el.dataset.pglay !== undefined) G.layout = el.value as Layout;
    else return;
    paint();
  });
  document.addEventListener('click', (e) => {
    if (!G) return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pgapply],[data-pgcancel]');
    if (!b) return;
    if (b.dataset.pgcancel !== undefined) closeDlg();
    else apply();
  });
}
