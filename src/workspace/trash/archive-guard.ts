import { confirmAction } from '../../ui/dialog';
import { translateText as t } from '../../lib/i18n';
import { paCanEdit } from '../../access/project-access-ui';
import { toast } from '../core/feedback';
import { render } from '../core/render';
import { go, route } from '../core/route';
import { S, STORE, logA, save } from '../core/state';
import { touch, findP, pathOf, setStatus } from '../core/tree';
import { esc } from '../core/util';

/** Actions that change a project. Reading, exporting and navigation stay free in an archived project. */
const EDIT_ACTS =
  /^(toggleDone|moveUp|moveDown|procClone|procDel|flowNew|flowDel|flowFromSteps|flowToSteps|imp[A-Z]\w*|pstep\w*|grpDone|procRmSrc|wsToggle|addSample|delSample|stepDone|addChem|delChem|procFile|rmProcFile|addImg|rmImg|cond|res|clearCond|clearRes|applyY|stColor|stColorSet|saveHist|clrHist|balEx|ucDim|pin\w*|addRow|delRow|clrSheet|addSer|delSer)$/;

/** Bring a project back from the archive. Shared by the Restore button and the edit prompt. */
export function unarchiveProject(id: string, stay = false): void {
  const project = findP(id);
  if (!project || !project.archived) return;
  delete project.archived;
  setStatus(project, 'running');
  touch(project);
  logA('Khôi phục <b>' + esc(project.name) + '</b> từ lưu trữ', project.id);
  save();
  S.open.tree = true;
  if (stay) render();
  else
    go('project', project.id, 'overview'); /* from the edit prompt, stay on the tab being edited */
  toast(`${t('Đã khôi phục')} “${project.name}”`);
}

let asking = false;
/** The archived project that holds `id`: the project itself or one of its parents (a sub-project is archived with its parent). */
export function archivedRoot(id: string): any {
  return pathOf(id).find((x: any) => x.archived) || null;
}

/** Ask to restore an archived project. Resolves true when the project was restored and can be edited. */
export async function askRestore(id: string): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    const ok = await confirmAction({
      title: t('Dự án đã lưu trữ'),
      message: t('Dự án này đang ở Lưu trữ. Khôi phục để chỉnh sửa?'),
      submit: t('Khôi phục và sửa'),
      cancel: t('Giữ nguyên'),
    });
    if (ok) unarchiveProject(id, true);
    return !!ok;
  } finally {
    asking = false;
  }
}

function archivedTarget(event: Event): { id: string; el: HTMLElement } | null {
  if (route.v !== 'project' || !route.id || STORE.role === 'viewer') return null;
  const project = findP(route.id);
  const root = project && archivedRoot(project.id);
  if (!project || !root || !paCanEdit(project.id)) return null;
  const el = event.target instanceof HTMLElement ? event.target : null;
  // The person's own table layout changes nothing in the project (specs/table-layout).
  if (!el || !el.closest('#view') || el.closest('[data-tlay]')) return null;
  const field = el.closest<HTMLElement>('input:not([type=search]),textarea,select');
  if (field && !field.closest('[data-go]')) return { id: root.id, el: field };
  const button = el.closest<HTMLElement>('[data-act]');
  if (button && EDIT_ACTS.test(button.dataset.act || '')) return { id: root.id, el: button };
  return null;
}

/** Editing an archived project asks first: restore it, or leave it as it is. */
export function installArchiveGuard(): void {
  const stop = (event: Event) => {
    const hit = archivedTarget(event);
    if (!hit) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (
      hit.el instanceof HTMLInputElement ||
      hit.el instanceof HTMLTextAreaElement ||
      hit.el instanceof HTMLSelectElement
    )
      hit.el.blur();
    void askRestore(hit.id);
  };
  document.addEventListener('click', stop, true);
  document.addEventListener('focusin', stop, true);
}
