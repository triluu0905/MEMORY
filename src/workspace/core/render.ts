import { closeFlowView } from '../../flowchart/view';
import { $ } from './util';
import { route } from './route';
import { drawAct, vArchive, vMenu } from '../shell/menu';
import { vTrash } from '../trash/trash-view';
import { vProject } from '../project/project';
import { runCalc, vCalc } from '../calc/calc';
import { vExport, xHead, xList, xSyncPick } from '../export/report';
import { paCanEdit, paWorkspaceHtml } from '../../access/project-access-ui';
import { drawChart, vChart } from '../calc/chart';
import { renderTree } from '../shell/sidebar';
import { renderBell, renderUser } from '../shell/topbar';
import { findP } from './tree';
import { STORE } from './state';
import { mountFlow } from '../project/flows';
import { vWorkspaceCrumb } from '../project/process-view';
import { vAnalysis } from '../analysis/analysis-view';
import { mountAnalysis } from '../analysis/analysis-mount';
/* ---------- render ---------- */
function render() {
  closeFlowView();
  var v = $('view');
  var y = scrollY;
  var keepScroll =
    (route.v === 'project' || route.v === 'calc' || route.v === 'chart' || route.v === 'export') &&
    v.dataset.v === route.v &&
    v.dataset.id === route.id &&
    v.dataset.tab === (route.tab || '');
  var tw = document.querySelector<any>('.tblwrap'),
    tl = tw ? tw.scrollLeft : 0,
    tt = tw ? tw.scrollTop : 0;
  v.innerHTML =
    route.v === 'menu'
      ? vMenu()
      : route.v === 'project'
        ? vProject()
        : route.v === 'calc'
          ? vCalc()
          : route.v === 'export'
            ? vExport()
            : route.v === 'archive'
              ? vArchive()
              : route.v === 'members'
                ? '<div class="view" id="mbrHost"></div>'
                : route.v === 'workspace'
                  ? paWorkspaceHtml()
                  : route.v === 'analysis'
                    ? vAnalysis()
                    : route.v === 'trash'
                      ? vTrash()
                      : vChart();
  v.dataset.v = route.v;
  v.dataset.id = route.id || '';
  v.dataset.tab = route.tab || '';
  if (keepScroll) {
    v.firstChild.style.animation = 'none';
    scrollTo(0, y);
    var t2 = document.querySelector<any>('.tblwrap');
    if (t2) {
      t2.scrollLeft = tl;
      t2.scrollTop = tt;
    }
  } else scrollTo(0, 0);
  renderTree();
  renderUser();
  renderBell();
  var curP = route.v === 'project' ? findP(route.id) : null;
  if (STORE.role === 'viewer' || (curP && !paCanEdit(curP.id))) {
    (v as HTMLElement)
      .querySelectorAll('input,textarea,select,button[data-act],button[data-step]')
      .forEach(function (el) {
        // These only move or filter the person's own view and change no data (data-tlay: specs/table-layout, Q4).
        if (
          !el.matches(
            '[data-go],[data-goP],[data-tlay],[data-act="archOpen"],[data-act="trashKind"],[data-archq],[data-trashq],[data-trashproj]',
          )
        )
          (el as HTMLInputElement).disabled = true;
      });
  }
  mountFlow();
  if (route.v === 'analysis') mountAnalysis();
  if (route.v === 'workspace') vWorkspaceCrumb();
  if (route.v === 'members') {
    var mh = $('mbrHost'),
      mm = (window as any).MemoryMountMembers;
    if (mm)
      mm(mh).catch(function () {
        mh.innerHTML = '<div class="empty"><h3>Không tải được thành viên</h3></div>';
      });
  }
  if (route.v === 'menu') drawAct();
  if (route.v === 'calc') runCalc();
  if (route.v === 'chart') drawChart();
  if (route.v === 'export') {
    $('xinfo').textContent = xList().length + ' dự án · A4';
    xSyncPick();
    xHead();
  }
}
var rz: ReturnType<typeof setTimeout> | undefined;
addEventListener('resize', function () {
  clearTimeout(rz);
  rz = setTimeout(function () {
    if (route.v === 'menu') drawAct();
  }, 150);
});

export { render };
