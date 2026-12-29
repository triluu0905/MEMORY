/** Page background behind the content area. Kept in this browser, like the theme. */
import { backgroundImage, parseBackground, type PageBackground } from './page-background';

const KEY = 'memory.background';
const CODE_KEY = 'memory.backgroundCode';
const CHOICES = ['grid', 'dots', 'plain', 'custom'] as const;
export type Background = (typeof CHOICES)[number];

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function backgroundChoice(): Background {
  const saved = read(KEY);
  return CHOICES.find((choice) => choice === saved) ?? 'grid';
}

export const savedCode = (): string => read(CODE_KEY) ?? '';

/** Sets the color and drawing of a code on one element, as two CSS variables that the styles read. */
export function paintBackground(target: HTMLElement, background: PageBackground): void {
  if (background.color) target.style.setProperty('--page-bg-color', background.color);
  else target.style.removeProperty('--page-bg-color');
  target.style.setProperty('--page-bg-image', backgroundImage(background));
}

export function applyBackground(choice: Background = backgroundChoice()): void {
  const root = document.documentElement;
  let shown = choice;
  if (choice === 'custom') {
    // Storage can hold anything, so the code is read again; a bad one shows the default.
    const parsed = parseBackground(savedCode());
    if (parsed.ok) paintBackground(root, parsed.background);
    else shown = 'grid';
  }
  root.dataset.bg = shown;
}

/** False when the browser cannot keep the choice; it then lasts until the next load. */
export function setBackgroundChoice(choice: Background, code?: string): boolean {
  let kept = true;
  try {
    if (code !== undefined) localStorage.setItem(CODE_KEY, code);
    localStorage.setItem(KEY, choice);
  } catch {
    kept = false;
  }
  if (kept || code === undefined) applyBackground(choice);
  else {
    const parsed = parseBackground(code);
    if (parsed.ok) paintBackground(document.documentElement, parsed.background);
    document.documentElement.dataset.bg = choice;
  }
  return kept;
}
