// Header of a card: title with an optional note on the left, one tag or control on the right.
// Arguments are HTML written by the caller, so escape user text before passing it.
export function cardHead(head: {
  title: string;
  /** One line under the title. */
  note?: string;
  /** Ready-made HTML under the title, when a plain note is not enough. */
  below?: string;
  /** Right side: a count tag, a button or a link. */
  end?: string;
  /** h2 when the card is a section of the page and needs an id to be labelled by. */
  tag?: 'h2' | 'h3';
  id?: string;
}): string {
  const { title, note, below = '', end = '', tag = 'h3', id } = head;
  return (
    `<div class="ch"><div><${tag}${id ? ` id="${id}"` : ''}>${title}</${tag}>` +
    `${note === undefined ? '' : `<p>${note}</p>`}${below}</div>${end}</div>`
  );
}
