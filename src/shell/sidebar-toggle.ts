const SIDEKEY = 'memory.sidebarHidden';

/** Burger, edge handle and scrim for the shared sidebar. Hidden state is remembered in the browser. */
export function bindSidebarToggle(): void {
  const app = document.querySelector<HTMLElement>('.app')!;
  const side = document.getElementById('side')!;
  const scrim = document.getElementById('sidescrim')!;
  const burger = document.getElementById('burger')!;
  const wide = window.matchMedia('(min-width:861px)');
  const sync = () =>
    burger.setAttribute(
      'aria-expanded',
      String(wide.matches ? !app.classList.contains('sidehide') : side.classList.contains('on')),
    );
  try {
    if (localStorage.getItem(SIDEKEY) === '1') app.classList.add('sidehide');
  } catch {
    /* storage unavailable */
  }
  burger.onclick = () => {
    if (wide.matches) {
      const hidden = app.classList.toggle('sidehide');
      try {
        localStorage.setItem(SIDEKEY, hidden ? '1' : '0');
      } catch {
        /* storage unavailable */
      }
    } else {
      side.classList.add('on');
      scrim.classList.add('on');
    }
    sync();
  };
  document.getElementById('sidetog')!.onclick = () => burger.click();
  scrim.onclick = () => {
    side.classList.remove('on');
    scrim.classList.remove('on');
    sync();
  };
  wide.addEventListener('change', sync);
  sync();
}
