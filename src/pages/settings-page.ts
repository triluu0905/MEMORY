import { iconSvg } from '../ui/icon';
import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import { ApiError, request, type Account, type Workspace } from '../lib/api';
import { auth } from '../lib/auth';
import { confirmAction, notice } from '../ui/dialog';
import { DEVICES_VIEW, wireDevices } from './settings-devices';
import { installTranslations, setLanguage, translateText } from '../lib/i18n';
import type { Background } from '../shell/background';
import { cardStyleChoice, setCardStyle, type CardStyle } from '../shell/card-style';
import { backgroundPanel, wireBackgroundPanel } from '../shell/background-panel';
import { setTextSize, textSizeChoice, type TextSize } from '../shell/text-size';
import { onThemeChange, setThemeChoice, themeChoice, type ThemeChoice } from '../shell/theme';

/** Account settings (specs/settings): account, security, appearance and data. */
const SAVED_FLAG = 'memory.settingsSaved';
const RESEND_COOLDOWN_MS = 60_000;
const TOO_MANY = 'Bạn thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.';

const field = (id: string, label: string, input: string) =>
  `<div class="set-f"><label for="${id}">${label}</label>${input}<p class="err" id="${id}Err" role="alert"></p></div>`;
const password = (id: string, label: string, autocomplete: string) =>
  field(
    id,
    label,
    `<span class="set-pw"><input id="${id}" type="password" autocomplete="${autocomplete}" aria-describedby="${id}Err"><button type="button" class="set-sec" data-eye="${id}" aria-label="Hiện mật khẩu" aria-pressed="false">${iconSvg('eye')}</button></span>`,
  );
const radio = (value: ThemeChoice, label: string) =>
  `<label class="set-radio"><input type="radio" name="theme" value="${value}"><span>${label}</span></label>`;
const sizeRadio = (value: TextSize, label: string) =>
  `<label class="set-radio"><input type="radio" name="textSize" value="${value}"><span>${label}</span></label>`;
const swatch = (value: Background, label: string) =>
  `<label class="set-radio"><input type="radio" name="background" value="${value}"><i class="set-swatch" data-swatch="${value}" aria-hidden="true"></i><span>${label}</span></label>`;
const cardSwatch = (value: CardStyle, label: string) =>
  `<label class="set-radio"><input type="radio" name="cardStyle" value="${value}"><i class="set-swatch" data-card-swatch="${value}" aria-hidden="true"></i><span>${label}</span></label>`;

/** One section shows at a time. The address keeps it (#security), so a reload opens the same one. */
const SECTIONS = [
  ['account', 'Tài khoản'],
  ['security', 'Bảo mật'],
  ['appearance', 'Giao diện'],
] as const;
const tab = ([id, label]: (typeof SECTIONS)[number]) =>
  `<button type="button" role="tab" class="pchip" id="tab-${id}" aria-controls="set-${id}" data-section="${id}">${label}</button>`;
const panel = ([id, label]: (typeof SECTIONS)[number], body: string) =>
  `<section role="tabpanel" id="set-${id}" aria-labelledby="tab-${id}" hidden><h2>${label}</h2>${body}</section>`;

const VIEW = `<div class="set">
${pageHead('Cài đặt', 'Tài khoản, bảo mật, giao diện và dữ liệu của bạn.')}
<div class="set-cols">
<div class="set-nav" role="tablist" aria-label="Các mục cài đặt">${SECTIONS.map(tab).join('')}</div>
${panel(
  SECTIONS[0],
  `
 <div class="set-mail"><span class="set-label">Email</span><b id="setEmail" translate="no"></b><span class="tag" id="setVerified"></span><button ${btnClass()} type="button" id="setResend" hidden>Gửi lại email xác minh</button></div>
 <p class="hint" id="setResendNote" role="status"></p>
 <form id="accountForm" novalidate>
  ${field('setUsername', 'Tên đăng nhập', '<input id="setUsername" translate="no" autocapitalize="none" autocomplete="username" spellcheck="false" maxlength="30" aria-describedby="setUsernameErr">')}
  ${field('setLab', 'Mã phòng lab', '<input id="setLab" translate="no" autocomplete="off" maxlength="120" aria-describedby="setLabErr">')}
  ${field('setLanguage', 'Ngôn ngữ', '<select id="setLanguage" data-menu="1" aria-label="Ngôn ngữ"><option value="vi">Tiếng Việt</option><option value="en" translate="no">English</option></select>')}
  <p class="set-msg" id="accountMsg" role="status"></p>
  <button ${btnClass(['pri'])} type="submit">Lưu</button>
 </form>
 <div class="set-row"><span class="set-label">Dự án trong không gian cá nhân của bạn</span><button ${btnClass()} type="button" id="setExport">Xuất dữ liệu cá nhân (JSON)</button></div>
 <p class="err" id="exportErr" role="alert"></p>`,
)}
${panel(
  SECTIONS[1],
  `
 <form id="passwordForm" novalidate>
  ${password('curPw', 'Mật khẩu hiện tại', 'current-password')}
  ${password('newPw', 'Mật khẩu mới', 'new-password')}
  ${password('againPw', 'Nhập lại mật khẩu mới', 'new-password')}
  <p class="set-msg" id="passwordMsg" role="status"></p>
  <button ${btnClass(['pri'])} type="submit">Đổi mật khẩu</button>
 </form>
 ${DEVICES_VIEW}
`,
)}
${panel(
  SECTIONS[2],
  `
 <fieldset class="set-theme"><legend>Chế độ màu</legend><div class="set-opts">${radio('light', 'Sáng')}${radio('dark', 'Tối')}${radio('auto', 'Theo máy')}</div></fieldset>
 <fieldset class="set-theme"><legend>Cỡ chữ</legend><div class="set-opts">${sizeRadio('small', 'Nhỏ')}${sizeRadio('medium', 'Vừa')}${sizeRadio('large', 'Lớn')}${sizeRadio('xlarge', 'Rất lớn')}</div></fieldset>
 <fieldset class="set-theme"><legend>Nền trang</legend><div class="set-opts">${swatch('grid', 'Kẻ ô')}${swatch('dots', 'Chấm')}${swatch('plain', 'Trơn')}${swatch('custom', 'Tự đặt')}</div></fieldset>
 ${backgroundPanel}
 <fieldset class="set-theme"><legend>Tiêu đề thẻ</legend><div class="set-opts">${cardSwatch('band', 'Dải nền')}${cardSwatch('bar', 'Vạch màu')}${cardSwatch('caps', 'Chữ in hoa')}</div></fieldset>`,
)}
</div>
</div>`;

const toLogin = () => location.replace(`/login.html?next=${encodeURIComponent(location.pathname)}`);

export async function startSettingsPage(): Promise<void> {
  const main = document.querySelector<HTMLElement>('main')!;
  let user: Account | null;
  try {
    user = await auth.restore();
  } catch (error) {
    console.error(error);
    main.innerHTML =
      '<section><p class="err" role="alert">Không tải được cài đặt.</p><button ' +
      btnClass() +
      ' type="button" id="setRetry">Thử lại</button></section>';
    document.getElementById('setRetry')!.onclick = () => location.reload();
    return;
  }
  if (!user) return toLogin();
  setLanguage(user.language);
  // What the person typed is theirs: never translate the signed-in name.
  document.getElementById('topName')!.setAttribute('translate', 'no');
  main.innerHTML = VIEW;
  render(main, user);
  installTranslations();
}

function wireSections(main: HTMLElement): void {
  const tabs = Array.from(main.querySelectorAll<HTMLButtonElement>('[data-section]'));
  const show = (id: string) => {
    const chosen = tabs.find((button) => button.dataset.section === id) ?? tabs[0]!;
    tabs.forEach((button) => {
      const on = button === chosen;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
      // Hidden, not removed: what the person typed stays when they look at another section.
      document.getElementById(`set-${button.dataset.section}`)!.hidden = !on;
    });
  };
  const open = (button: HTMLButtonElement) => {
    history.replaceState(history.state, '', `#${button.dataset.section}`);
    show(button.dataset.section!);
  };
  tabs.forEach((button, index) => {
    button.onclick = () => open(button);
    button.onkeydown = (event) => {
      const moves: Record<string, number> = {
        ArrowDown: index + 1,
        ArrowRight: index + 1,
        ArrowUp: index - 1,
        ArrowLeft: index - 1,
        Home: 0,
        End: -1,
      };
      const target = moves[event.key];
      if (target === undefined) return;
      event.preventDefault();
      const next = tabs.at(target % tabs.length)!;
      next.focus();
      open(next);
    };
  });
  const fromAddress = () => show(location.hash.slice(1));
  window.addEventListener('hashchange', fromAddress);
  fromAddress();
}

function render(main: HTMLElement, account: Account): void {
  wireSections(main);
  let user = account;
  let leaving = false;
  const el = <T extends HTMLElement = HTMLInputElement>(id: string) =>
    document.getElementById(id) as T;
  const username = el('setUsername');
  const lab = el('setLab');
  const language = el<HTMLSelectElement>('setLanguage');
  const passwords = [el('curPw'), el('newPw'), el('againPw')] as const;

  const fill = () => {
    username.value = user.username || '';
    lab.value = user.lab || '';
    language.value = user.language || 'vi';
  };
  const show = (id: string, text: string) => {
    el(`${id}`).textContent = text;
  };
  const clearErrors = (form: HTMLElement) => {
    form.querySelectorAll('.err, .set-msg').forEach((node) => (node.textContent = ''));
    form.querySelectorAll('[aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
  };
  const fieldError = (id: string, text: string) => {
    el(id).setAttribute('aria-invalid', 'true');
    show(`${id}Err`, text);
    el(id).focus();
  };
  /** The message for a failed request. An ended session goes to sign in instead. */
  const reason = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      leaving = true;
      toLogin();
      return '';
    }
    if (error instanceof ApiError && error.status === 429) return TOO_MANY;
    return error instanceof Error ? error.message : 'Yêu cầu không thành công.';
  };
  const dirty = () =>
    username.value.trim() !== (user.username || '') ||
    lab.value.trim() !== (user.lab || '') ||
    language.value !== (user.language || 'vi') ||
    passwords.some((input) => input.value !== '');
  /** One request at a time per button. */
  const once = async (button: HTMLButtonElement, work: () => Promise<void>) => {
    button.disabled = true;
    try {
      await work();
    } finally {
      button.disabled = false;
    }
  };

  el('setEmail').textContent = user.email;
  const verified = user.emailVerified !== false;
  show('setVerified', verified ? 'Đã xác minh' : 'Chưa xác minh');
  const resend = el<HTMLButtonElement>('setResend');
  resend.hidden = verified || user.emailVerificationRequired === false;
  resend.onclick = async () => {
    resend.disabled = true;
    try {
      const result = await auth.resendVerification();
      if (result.alreadyVerified) {
        resend.hidden = true;
        show('setVerified', 'Đã xác minh');
        return;
      }
      show(
        'setResendNote',
        'Đã yêu cầu gửi email xác minh. Email sẽ đến trong ít phút, hãy kiểm tra hộp thư của bạn.',
      );
      window.setTimeout(() => (resend.disabled = false), RESEND_COOLDOWN_MS);
    } catch (error) {
      const early = error instanceof ApiError && error.status === 429;
      show('setResendNote', early ? 'Hãy đợi 60 giây rồi gửi lại.' : reason(error));
      resend.disabled = false;
    }
  };

  fill();
  if (sessionStorage.getItem(SAVED_FLAG)) {
    sessionStorage.removeItem(SAVED_FLAG);
    show('accountMsg', 'Đã lưu cài đặt.');
  }

  const accountForm = el<HTMLFormElement>('accountForm');
  accountForm.onsubmit = (event) => {
    event.preventDefault();
    clearErrors(accountForm);
    void once(accountForm.querySelector<HTMLButtonElement>('[type=submit]')!, async () => {
      try {
        const before = user.language;
        user = await auth.update({
          name: user.name,
          lab: lab.value.trim(),
          language: language.value === 'en' ? 'en' : 'vi',
          username: username.value.trim(),
        });
        fill();
        el('topName').textContent = user.name;
        if (user.language !== before) {
          sessionStorage.setItem(SAVED_FLAG, '1');
          setLanguage(user.language);
          leaving = true;
          location.reload();
          return;
        }
        show('accountMsg', 'Đã lưu cài đặt.');
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 409 || status === 400) fieldError('setUsername', reason(error));
        else show('accountMsg', reason(error));
      }
    });
  };

  main.querySelectorAll<HTMLButtonElement>('[data-eye]').forEach((button) => {
    button.onclick = () => {
      const input = el(button.dataset.eye!);
      const open = input.type === 'password';
      input.type = open ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(open));
      button.setAttribute('aria-label', open ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
      button.querySelector('use')!.setAttribute('href', open ? '#i-eye-off' : '#i-eye');
    };
  });

  const reloadDevices = wireDevices(reason);
  const passwordForm = el<HTMLFormElement>('passwordForm');
  passwordForm.onsubmit = (event) => {
    event.preventDefault();
    clearErrors(passwordForm);
    const [current, next, again] = passwords;
    if (!current.value) return fieldError('curPw', 'Nhập mật khẩu hiện tại.');
    if (next.value.length < 12 || next.value.length > 256)
      return fieldError('newPw', 'Mật khẩu phải có từ 12 đến 256 ký tự.');
    if (next.value === current.value)
      return fieldError('newPw', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    if (again.value !== next.value) return fieldError('againPw', 'Hai mật khẩu mới không khớp.');
    void once(passwordForm.querySelector<HTMLButtonElement>('[type=submit]')!, async () => {
      try {
        await auth.changePassword(current.value, next.value);
        passwords.forEach((input) => (input.value = ''));
        show('passwordMsg', 'Đã đổi mật khẩu. Các thiết bị khác đã đăng xuất.');
        void reloadDevices();
      } catch (error) {
        if (error instanceof ApiError && error.code === 'wrong_password')
          fieldError('curPw', error.message);
        else show('passwordMsg', reason(error));
      }
    });
  };

  const logoutAll = el<HTMLButtonElement>('setLogoutAll');
  logoutAll.onclick = async () => {
    const yes = await confirmAction({
      title: translateText('Đăng xuất mọi thiết bị'),
      message: translateText('Bạn sẽ đăng xuất trên mọi thiết bị, kể cả thiết bị này.'),
      submit: translateText('Đăng xuất'),
      cancel: translateText('Hủy'),
      danger: true,
    });
    if (!yes) return;
    void once(logoutAll, async () => {
      try {
        await auth.logoutAll();
        leaving = true;
        location.href = '/login.html?out=1';
      } catch (error) {
        notice(main, translateText(reason(error)), true);
      }
    });
  };

  const themes = main.querySelectorAll<HTMLInputElement>('input[name=theme]');
  const markTheme = () =>
    themes.forEach((input) => (input.checked = input.value === themeChoice()));
  markTheme();
  themes.forEach((input) => (input.onchange = () => setThemeChoice(input.value as ThemeChoice)));
  onThemeChange(markTheme);

  main.querySelectorAll<HTMLInputElement>('input[name=textSize]').forEach((input) => {
    input.checked = input.value === textSizeChoice();
    input.onchange = () => setTextSize(input.value as TextSize);
  });

  wireBackgroundPanel(main);
  main.querySelectorAll<HTMLInputElement>('input[name=cardStyle]').forEach((input) => {
    input.checked = input.value === cardStyleChoice();
    input.onchange = () => void setCardStyle(input.value as CardStyle);
  });

  const exportButton = el<HTMLButtonElement>('setExport');
  exportButton.onclick = () => {
    show('exportErr', '');
    void once(exportButton, async () => {
      try {
        // No workspace parameter: the server answers with the personal workspace only.
        const { data } = await request<{ data: Workspace | null }>('/workspace');
        download('memory-lab.json', JSON.stringify(data ?? { projects: [], charts: [] }, null, 2));
      } catch (error) {
        show('exportErr', reason(error));
      }
    });
  };

  // Signing out from the sidebar is a choice to leave; do not ask again afterwards.
  document.getElementById('pageLogout')?.addEventListener('click', () => (leaving = true));
  window.addEventListener('beforeunload', (event) => {
    if (!leaving && dirty()) event.preventDefault();
  });
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
