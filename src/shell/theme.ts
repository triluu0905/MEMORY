const KEY = 'memory.theme';
type Theme = 'light' | 'dark';

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
}

function current(): Theme {
  return stored() ?? (window.matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
}

function apply(t: Theme): void {
  document.documentElement.dataset.theme = t;
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  const label = t === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
  btn.setAttribute('aria-pressed', String(t === 'dark'));
  btn.querySelector('use')?.setAttribute('href', t === 'dark' ? '#i-sun' : '#i-moon');
}

/** Applies the saved or system theme. Call early to avoid a flash. */
export function initTheme(): void {
  apply(current());
}

/** Wires the topbar theme button. The choice is remembered in the browser. */
export function bindThemeToggle(): void {
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  apply(current());
  btn.onclick = () => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage unavailable */
    }
    apply(next);
  };
}
