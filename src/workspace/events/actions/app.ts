import { register } from '.';
import { closeDlg, helpDlg, profileDlg, settingsDlg } from '../../dialogs/dialogs';
import { S, STORE, save, saveT } from '../../core/state';
import { $ } from '../../core/util';
import { toast } from '../../core/feedback';
import { render } from '../../core/render';
import { setLanguage } from '../../../lib/i18n';

const closeUserPop = () => $('upop').classList.remove('on');

register('close', () => closeDlg());
register('settings', () => {
  closeUserPop();
  settingsDlg();
});
register('profile', () => {
  closeUserPop();
  profileDlg();
});
register('help', () => {
  closeUserPop();
  helpDlg();
});
register('saveSettings', () => {
  void (async function () {
    try {
      const user = await window.MemoryAuth.update({
        name: S.user.name,
        lab: $('setLab').value.trim(),
        language: $('setLanguage').value,
        username: $('setUsername').value.trim(),
      });
      S.user.name = user.name;
      S.user.username = user.username || '';
      S.user.lab = user.lab;
      S.user.language = user.language;
      setLanguage(user.language);
      save();
      closeDlg();
      render();
    } catch (error: any) {
      toast(error && error.message ? error.message : 'Không lưu được cài đặt');
    }
  })();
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
register('logoutAll', () => {
  void (async function () {
    if (saveT) clearTimeout(saveT);
    STORE.save(S);
    if (!(await STORE.flush())) {
      toast('Chưa lưu được dữ liệu, hãy thử lại sau.');
      return;
    }
    try {
      await window.MemoryAuth.logoutAll();
      location.href = '/login.html?out=1';
    } catch (error) {
      toast('Không đăng xuất được. Hãy thử lại.');
    }
  })();
});
register('more', () => {
  /* placeholder: no action */
});
