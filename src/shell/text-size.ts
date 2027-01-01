/** Text size of the app. Kept in this browser, like the theme. The factors are in tokens.css (`data-text`). */
const KEY = 'memory.textSize';
const CHOICES = ['small', 'medium', 'large', 'xlarge'] as const;
export type TextSize = (typeof CHOICES)[number];

export function textSizeChoice(): TextSize {
  try {
    const saved = localStorage.getItem(KEY);
    return CHOICES.find((choice) => choice === saved) ?? 'medium';
  } catch {
    return 'medium';
  }
}

/** Call before the shell is drawn, so the text does not change size on screen. */
export function applyTextSize(choice: TextSize = textSizeChoice()): void {
  document.documentElement.dataset.text = choice;
}

/** When the browser cannot keep the choice, it lasts until the next load. */
export function setTextSize(choice: TextSize): void {
  try {
    if (choice === 'medium') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable */
  }
  applyTextSize(choice);
}
