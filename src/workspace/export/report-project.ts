/* Facts about the project that the two report templates print: team, manager, start, keywords, equipment, materials.
   Each one is what the writer typed, or is read from the project while the box is empty. */
import { iptClass, taClass } from '../../ui/field';
import { paMembers } from '../../access/project-access-ui';
import { range } from '../../lib/report-timeline';
import { typeLabel } from '../analysis/analysis';
import { S } from '../core/state';
import { esc } from '../core/util';
import { chemRows } from './report';
import { measures } from './report-measures';
import { XO, xAll } from './report-state';
import { groups, isPhoto } from './report-steps';
import type { Project } from '../../lib/workspace-types';

const split = (text: unknown, by: RegExp): string[] => [
  ...new Set(
    String(text ?? '')
      .split(by)
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];
const typed = (key: string, by = /\n/): string[] => split(XO[key], by);
const or = (own: string[], auto: () => string[]) => (own.length ? own : auto());

/** Procedures that the chosen samples follow. A project without samples yet still shows its plan. */
export const usedProcesses = (list: Project[]) =>
  list.flatMap((p) => {
    const planned = !xAll().find((x) => x.id === p.id)?.samples.length;
    return p.processes.filter((pr) => planned || p.samples.some((s) => s.processId === pr.id));
  });

/** Boxes of the drawn flowcharts of those procedures. */
const nodes = (list: Project[]): { type: string; title?: string; equip?: string }[] =>
  [...usedProcesses(list), ...list.flatMap((p) => p.flows)].flatMap((x) =>
    Array.isArray(x.flow?.nodes) ? x.flow.nodes : [],
  );

const auto = {
  team: (list: Project[]) => {
    const names = paMembers(list[0].id).map((m) => m.name);
    return names.length ? names : [S.user.name].filter(Boolean);
  },
  boss: (list: Project[]) =>
    paMembers(list[0].id)
      .filter((m) => m.role === 'owner')
      .map((m) => m.name),
  keys: (list: Project[]) =>
    chemRows(list)
      .slice(0, 5)
      .map((c) => c.name as string),
  equip: (list: Project[]) =>
    split(
      nodes(list)
        .map((n) => n.equip || '')
        .join('\n'),
      /[\n;]/,
    ),
  mats: (list: Project[]) =>
    split(
      nodes(list)
        .filter((n) => n.type === 'start')
        .map((n) => n.title || '')
        .join('\n'),
      /\n/,
    ),
};

export const teamOf = (list: Project[]) => or(typed('team'), () => auto.team(list));
export const bossOf = (list: Project[]) => or(typed('boss'), () => auto.boss(list)).join(', ');
export const keywordsOf = (list: Project[]) => or(typed('keys', /[;,\n]/), () => auto.keys(list));
export const materialsOf = (list: Project[]) => or(typed('mats'), () => auto.mats(list));
export const startOf = (list: Project[]): string =>
  XO.start || range(list.flatMap((p) => p.samples.map((s) => s.date)))?.from || '';

/** Equipment with what it was used for. The instruments of the measurements are always added. */
export function equipmentOf(list: Project[]): { name: string; use: string }[] {
  const rows = new Map<string, Set<string>>();
  const add = (name: string, use: string) => rows.set(name, (rows.get(name) ?? new Set()).add(use));
  or(typed('equip'), () => auto.equip(list)).forEach((name) => add(name, 'Thí nghiệm'));
  measures(list).forEach((a) => a.inst.trim() && add(a.inst.trim(), typeLabel(a)));
  return [...rows].map(([name, use]) => ({ name, use: [...use].join(', ') }));
}

/* ---------- photos of the materials: the writer ticks them among the photos of the trials ---------- */
type Photo = { id?: string; src: string; name: string };
export const photoKey = (im: Photo): string => im.id || im.src;
export const isMaterial = (im: Photo): boolean => XO.matimg.includes(photoKey(im));
const photosIn = (list: Project[]) =>
  groups(list).flatMap((g) =>
    g.entries.flatMap(({ s, st }) =>
      (st.images as Photo[]).filter(isPhoto).map((im) => ({ im, s })),
    ),
  );
export const materialPhotos = (list: Project[]) => photosIn(list).filter((x) => isMaterial(x.im));

export function matPickHTML(): string {
  const all = photosIn(xAll());
  if (!all.length) return '<small>Chưa có ảnh nào trong các mẫu.</small>';
  return (
    '<div class="xpl" role="group" aria-label="Ảnh nguyên liệu">' +
    all
      .map(
        ({ im, s }) =>
          `<label class="xo"><input type="checkbox" data-xm="${esc(photoKey(im))}"${isMaterial(im) ? ' checked' : ''}>` +
          `<span translate="no"><b>${esc(im.name)}</b></span><small translate="no">${esc(s.code)}</small></label>`,
      )
      .join('') +
    '</div>'
  );
}

/** What each box shows while it is empty: the values found in the project. */
export function hintOf(key: string): string {
  const list = xAll();
  const find = (auto as Record<string, ((l: Project[]) => string[]) | undefined>)[key];
  if (!list.length || !find) return '';
  return find(list).join(key === 'keys' ? '; ' : '\n');
}

/** The boxes of the "Thông tin đề tài" group. */
export function projectFields(): string {
  const field = (key: string, label: string, note: string, area = true) =>
    `<label><span>${label}</span>` +
    (area
      ? `<textarea ${taClass()} data-xt="${key}" maxlength="1500" placeholder="${esc(hintOf(key) || note)}">${esc(XO[key])}</textarea>`
      : `<input ${iptClass()} data-xt="${key}" maxlength="120" placeholder="${esc(hintOf(key) || note)}" value="${esc(XO[key])}">`) +
    '</label>';
  return (
    '<div class="xtx"><small>Ô để trống thì lấy từ dự án.</small>' +
    field('group', 'Tên nhóm', 'Nhập tên nhóm', false) +
    field('team', 'Thành viên', 'Mỗi dòng một người') +
    field('boss', 'Người quản lý', 'Nhập tên', false) +
    `<label><span>Ngày bắt đầu dự án</span><input ${iptClass()} type="date" data-xt="start" value="${esc(XO.start)}"></label>` +
    '<small>Để trống thì lấy ngày của mẫu đầu tiên.</small>' +
    '<div class="xtx xart">' +
    field('keys', 'Từ khóa', 'Cách nhau bằng dấu phẩy', false) +
    '</div>' +
    field('equip', 'Thiết bị thí nghiệm', 'Mỗi dòng một thiết bị') +
    field('mats', 'Nguyên liệu', 'Mỗi dòng một nguyên liệu') +
    '<div><span>Ảnh nguyên liệu</span><div id="xmat">' +
    matPickHTML() +
    '</div></div></div>'
  );
}
