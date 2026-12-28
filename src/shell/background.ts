/** Page background behind the content area. Kept in this browser, like the theme. */
const KEY = 'memory.background';
const CHOICES = ['grid', 'dots', 'plain'] as const;
export type Background = (typeof CHOICES)[number];

export function backgroundChoice(): Background {
  try {
    const saved = localStorage.getItem(KEY);
    return CHOICES.find((choice) => choice === saved) ?? 'grid';
  } catch {
    return 'grid';
  }
}

export function applyBackground(choice: Background = backgroundChoice()): void {
  document.documentElement.dataset.bg = choice;
}

export function setBackgroundChoice(choice: Background): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable */
  }
  applyBackground(choice);
}
