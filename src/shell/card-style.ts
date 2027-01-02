/** How card titles look (the `.ch` header). Kept in this browser, like the page background. */
const KEY = 'memory.cardStyle';
const CHOICES = ['band', 'bar', 'caps'] as const;
export type CardStyle = (typeof CHOICES)[number];

export function cardStyleChoice(): CardStyle {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked; the default shows.
  }
  return CHOICES.find((choice) => choice === saved) ?? 'band';
}

export function applyCardStyle(choice: CardStyle = cardStyleChoice()): void {
  document.documentElement.dataset.card = choice;
}

/** False when the browser cannot keep the choice; it then lasts until the next load. */
export function setCardStyle(choice: CardStyle): boolean {
  applyCardStyle(choice);
  try {
    localStorage.setItem(KEY, choice);
    return true;
  } catch {
    return false;
  }
}
