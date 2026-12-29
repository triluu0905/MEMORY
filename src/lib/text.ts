/** Text helpers every screen shares. No DOM, so tests and the server build can load this file. */

const ENTITY: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Make a value safe inside HTML or SVG text and quoted attributes. Null and undefined become empty text. */
export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ENTITY[c]!);
}

/** "Mẫu bê tông Đà Nẵng" becomes "mau-be-tong-da-nang"; at most 40 characters, may be empty. */
export function slugify(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}
