import { register } from '.';
import { closeDlg, helpDlg } from '../../dialogs/dialogs';
import { S, STORE, save, saveT } from '../../core/state';
import { $ } from '../../core/util';
import { toast } from '../../core/feedback';

const closeUserPop = () => $('upop').classList.remove('on');

register('close', () => closeDlg());
/** Settings is its own page. Save first so that leaving the workspace loses nothing. */
async function openSettings(): Promise<void> {
  closeUserPop();
  if (saveT) clearTimeout(saveT);
  STORE.save(S);
  if (!(await STORE.flush())) {
    toast('Chưa lưu được dữ liệu, hãy thử lại sau.');
    return;
  }
  location.href = '/me/settings';
}
register('settings', () => void openSettings());
register('profile', () => void openSettings());
register('help', () => {
  closeUserPop();
  helpDlg();
});
register('logout', () => {
  void (async function () {
    if (saveT) clearTimeout(saveT);
    STORE.save(S);
    if (!(await STORE.flush())) {
      toast('Chưa lưu được dữ liệu, hãy thử lại sau.');
      return;
    }
    try {
      await window.MemoryAuth.logout();
      location.href = '/login.html?out=1';
    } catch (error) {
      toast('Không đăng xuất được. Hãy thử lại.');
    }
  })();
});
register('more', () => {
  /* placeholder: no action */
});
