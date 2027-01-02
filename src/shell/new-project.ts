import { auth } from '../lib/auth';
import { openContextMenu, type MenuItem } from '../ui/context-menu';
import { fetchPlaces } from './place';
import { placeChoices, type PlaceChoice } from './place-choices';
import { SIDEBAR_ACTION, type SidebarAction } from './sidebar-html';

/** `Dự án mới` asks where first. Every button that creates a top-level project goes through here. */
export async function chooseProjectPlace(options: {
  opener: HTMLElement;
  current: string;
  /** Create in the place that is already open. */
  create: () => void;
  /** Write unsaved changes before leaving for another place; false keeps the person here. */
  save?: () => Promise<boolean>;
  fail: (message: string) => void;
}): Promise<void> {
  const box = options.opener.getBoundingClientRect();
  let places: PlaceChoice[];
  try {
    const [listing, me] = await Promise.all([fetchPlaces(), auth.restore()]);
    places = placeChoices(listing, me!.id, options.current);
  } catch {
    // Never guess: a project made in the wrong place cannot be moved.
    options.fail('Không tải được danh sách nơi tạo dự án. Thử lại.');
    return;
  }
  if (places.length === 1 && places[0]!.current) {
    options.create();
    return;
  }
  const items: MenuItem[] = [{ heading: 'Tạo dự án ở' }];
  places.forEach((place, i) => {
    if (i && place.lab !== places[i - 1]!.lab && !place.lab) items.push({ separator: true });
    if (place.lab && place.lab !== places[i - 1]?.lab) items.push({ heading: place.lab });
    items.push({ label: place.label, data: { place: String(i) } });
  });
  openContextMenu(items, box.left, box.bottom + 4, {
    label: 'Tạo dự án ở',
    opener: options.opener,
  });
  const menu = document.querySelector<HTMLElement>('.ctxmenu');
  if (!menu) return;
  menu.classList.add('sm-menu');
  // Lab and team names were typed by people: show them as written.
  menu
    .querySelectorAll('.ctx-head')
    .forEach((head, i) => i && head.setAttribute('translate', 'no'));
  menu.querySelectorAll<HTMLButtonElement>('[data-place]').forEach((button) => {
    const place = places[Number(button.dataset.place)]!;
    if (place.lab) button.setAttribute('translate', 'no');
    button.setAttribute('role', 'menuitemradio');
    button.setAttribute('aria-checked', String(place.current));
    button.classList.toggle('on', place.current);
    if (place.current) button.focus();
    button.addEventListener('click', () => void pick(place));
  });

  async function pick(place: PlaceChoice): Promise<void> {
    if (place.current) {
      options.create();
      return;
    }
    if (options.save && !(await options.save())) {
      options.fail('Chưa lưu được thay đổi ở đây nên chưa chuyển nơi. Thử lại.');
      return;
    }
    // The other place creates it once it has loaded.
    sessionStorage.setItem(
      SIDEBAR_ACTION,
      JSON.stringify({ act: 'createRoot' } satisfies SidebarAction),
    );
    location.href = place.base;
  }
}
