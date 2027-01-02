import { btnClass, btnNames } from '../ui/button';
import { showDate } from '../ui/date';
import { confirmAction } from '../ui/dialog';
import { ApiError } from '../lib/api';
import { auth, type Device } from '../lib/auth';
import { translateText } from '../lib/i18n';

/** The signed-in devices in Settings, Security (specs/settings, R16). */
export const DEVICES_VIEW = `<div class="set-row"><h3 class="set-label" id="devicesTitle" tabindex="-1">Thiết bị đang đăng nhập</h3><button ${btnClass()} type="button" id="setLogoutAll">Đăng xuất mọi thiết bị</button></div>
 <ul class="set-devices" id="setDevices" aria-labelledby="devicesTitle"></ul>
 <p class="set-msg" id="devicesMsg" role="status"></p>
 <p class="err" id="devicesErr" role="alert"></p>
 <button ${btnClass()} type="button" id="devicesRetry" hidden>Thử lại</button>`;

const span = (text: string, own = false) => {
  const node = document.createElement('span');
  node.textContent = text;
  if (own) node.setAttribute('translate', 'no');
  return node;
};
const when = (label: string, time: string) => {
  const node = document.createElement('span');
  node.append(span(label), ' ', span(showDate(time), true));
  return node;
};

/** Fills the list and returns a function that loads it again. `reason` gives the message for a failed request. */
export function wireDevices(reason: (error: unknown) => string): () => Promise<void> {
  const list = document.getElementById('setDevices')!;
  const message = document.getElementById('devicesMsg')!;
  const failure = document.getElementById('devicesErr')!;
  const retry = document.getElementById('devicesRetry') as HTMLButtonElement;
  let latest = 0;

  const signOut = async (device: Device, button: HTMLButtonElement) => {
    const yes = await confirmAction({
      title: translateText('Đăng xuất thiết bị đã chọn?'),
      message: `${device.device || translateText('Thiết bị không rõ tên')}. ${translateText('Muốn dùng tiếp trên thiết bị đó thì phải đăng nhập lại.')}`,
      submit: translateText('Đăng xuất'),
      cancel: translateText('Hủy'),
      danger: true,
    });
    if (!yes) return;
    button.disabled = true;
    message.textContent = failure.textContent = '';
    try {
      await auth.endDevice(device.id);
    } catch (error) {
      // 404: it signed out by itself meanwhile, which is the wanted result.
      if (!(error instanceof ApiError && error.status === 404)) {
        failure.textContent = reason(error);
        button.disabled = false;
        return;
      }
    }
    await load();
    message.textContent = 'Đã đăng xuất thiết bị.';
    // The pressed button is gone; keep the keyboard in this part of the page.
    document.getElementById('devicesTitle')!.focus();
  };

  const row = (device: Device) => {
    const item = document.createElement('li');
    const text = document.createElement('div');
    const name = document.createElement('b');
    name.id = `device-${device.id}`;
    name.textContent = device.device || 'Thiết bị không rõ tên';
    if (device.device) name.setAttribute('translate', 'no');
    const times = document.createElement('p');
    times.className = 'hint';
    if (device.createdAt) times.append(when('Đăng nhập ngày', device.createdAt));
    if (device.lastSeenAt && !device.current)
      times.append(when('Dùng gần nhất', device.lastSeenAt));
    text.append(name, times);
    item.append(text);
    if (device.current) {
      const tag = span('Thiết bị này');
      tag.className = 'tag';
      item.append(tag);
      return item;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = btnNames();
    button.textContent = 'Đăng xuất';
    button.setAttribute('aria-describedby', name.id);
    button.onclick = () => void signOut(device, button);
    item.append(button);
    return item;
  };

  const load = async () => {
    const turn = (latest += 1);
    retry.hidden = true;
    failure.textContent = '';
    if (!list.children.length) message.textContent = 'Đang tải…';
    try {
      const devices = await auth.devices();
      if (turn !== latest) return;
      list.replaceChildren(...devices.map(row));
    } catch (error) {
      if (turn !== latest) return;
      console.error(error);
      const text = reason(error);
      failure.textContent = text && 'Không tải được danh sách thiết bị.';
      retry.hidden = false;
    }
    message.textContent = '';
  };
  retry.onclick = () => void load();
  void load();
  return load;
}
