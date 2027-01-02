import { closeHistory } from '../project/history';
import { go, href, parse, route, setNamer } from './route';
import { findP } from './tree';
import { render } from './render';
import { S, SESS, STORE, saveT } from './state';
import { installTranslations, keepUserText, locale, setLanguage } from '../../lib/i18n';
import { userText } from '../../lib/user-text';
import { TPL } from '../calc/chart-engine';
import { installProjectAccess } from '../../access/project-access-ui';
import { toast } from './feedback';
import { closeDlg, openDlg } from '../dialogs/dialogs';
import { OPEN_SAMPLE } from '../../shell/topbar';
import { openSample } from '../project/open-sample';
addEventListener('routechange', function () {
  closeHistory();
  parse();
  render();
});

/* boot */
addEventListener('beforeunload', function (e) {
  if (saveT || STORE.hasPending()) {
    e.preventDefault();
    e.returnValue = '';
  }
});
setNamer(function (id) {
  var p = findP(id);
  return p ? p.name || '' : undefined;
});
parse();
document.querySelector('.brand')?.setAttribute('href', href('menu'));
addEventListener('routechange', function () {
  if (route.v === 'project' && route.id) {
    S.lastP = route.id;
  }
});
// Chart and series names the app fills in from its templates.
const appNames = Object.values(TPL).flatMap((tpl) => [
  tpl.name,
  ...(tpl.std ? ['Đường chuẩn ' + tpl.std, 'Chuẩn ' + tpl.std] : []),
]);
keepUserText(() => userText(S, appNames));
setLanguage(SESS.language || 'vi');
installTranslations();
render();
installProjectAccess({
  projects: function () {
    return S.projects;
  },
  workspaceId: function () {
    return STORE.workspaceId;
  },
  wsRole: function () {
    return STORE.role;
  },
  me: function () {
    return SESS.id;
  },
  go: function (v, id) {
    go(v, id || null);
  },
  toast: toast,
  openDlg: function (h) {
    openDlg(h);
  },
  closeDlg: function () {
    closeDlg();
  },
  rerender: function () {
    render();
  },
  locale: locale,
  people: function () {
    return STORE.people();
  },
});

// A sample picked in the search or bell of another page.
const picked = sessionStorage.getItem(OPEN_SAMPLE);
if (picked) {
  sessionStorage.removeItem(OPEN_SAMPLE);
  const { p, sid } = JSON.parse(picked) as { p: string; sid: string };
  openSample(p, sid);
}

export {};
