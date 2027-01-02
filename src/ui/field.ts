/** Every boxed field gets its classes here, so a new variant cannot appear by typing a class name.
    ipt: a one-line field. sel: a select. ta: a multi-line field. Table cells, titles and search
    boxes keep their own class. hook: a layout or script class, never a look. */
const join = (...names: string[]) => names.filter(Boolean).join(' ');

export const iptClass = (hook = '') => 'class="' + join('ipt', hook) + '"';
export const selClass = (hook = '') => 'class="' + join('sel', hook) + '"';
/** For element.className. */
export const taNames = (hook = '') => join('ta', hook);
export const taClass = (hook = '') => 'class="' + taNames(hook) + '"';
/** An optional note: one line while empty, grows with its text. Keep the placeholder short and put
    the long guidance in title. Not for paste or code boxes, which keep a fixed height. */
export const noteClass = (hook = '') => taClass(join('grow', hook));
