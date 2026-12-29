import { btnNames } from '../ui/button';
import { auth } from '../lib/auth';
import { ApiError, type Account } from '../lib/api';

const SENT_NOTICE_MS = 5000;
const RESEND_COOLDOWN_S = 60;
const PROMPT_TEXT =
  'Email của bạn chưa được xác minh. Hãy xác minh để tạo doanh nghiệp và mời thành viên.';
const RESEND_LABEL = 'Gửi lại email xác minh';

let focusHooked = false;

/** Re-check the account when the tab regains focus, so verifying in another tab clears the banner. */
function hookFocusRecheck(): void {
  if (focusHooked) return;
  focusHooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !document.getElementById('verifyBanner')) return;
    auth
      .restore()
      .then((user) => {
        if (!user || user.emailVerified !== false || user.emailVerificationRequired === false)
          document.getElementById('verifyBanner')?.remove();
      })
      .catch(() => undefined);
  });
}

/** Show a banner under the top bar while the signed-in email is not verified. The button asks for a new link. */
export function mountVerifyBanner(user: Account | null): void {
  document.getElementById('verifyBanner')?.remove();
  if (!user || user.emailVerified !== false || user.emailVerificationRequired === false) return;
  const top = document.querySelector('.main > .top');
  if (!top) return;
  hookFocusRecheck();
  const banner = document.createElement('div');
  banner.id = 'verifyBanner';
  banner.className = 'verifybar';
  banner.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = PROMPT_TEXT;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = btnNames(['sm']);
  button.textContent = RESEND_LABEL;

  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const result = await auth.resendVerification();
      if (result.alreadyVerified) {
        banner.remove();
        return;
      }
      text.textContent =
        'Đã yêu cầu gửi email xác minh. Email sẽ đến trong ít phút, hãy kiểm tra hộp thư của bạn.';
      // Keep the button locked for a cooldown so the link cannot be spammed.
      window.setTimeout(() => {
        if (banner.isConnected) button.disabled = false;
      }, RESEND_COOLDOWN_S * 1000);
      window.setTimeout(() => {
        if (banner.isConnected) text.textContent = PROMPT_TEXT;
      }, SENT_NOTICE_MS);
    } catch (error) {
      text.textContent =
        error instanceof ApiError && error.status === 429
          ? 'Bạn thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.'
          : 'Không thể gửi email xác minh.';
      button.disabled = false;
    }
  });
  banner.append(text, button);
  top.after(banner);
}
