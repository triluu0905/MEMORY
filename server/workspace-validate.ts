/** Checks a workspace document before it is stored. Identifier fields must be plain tokens so they can never carry markup. */
const TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const ID_KEYS = new Set(['id', 'project', 'tpl', 'status', 'sid', 'pid']);
const MAX_DEPTH = 24;
const MAX_NODES = 400_000;
const SAFE_SRC = /^(data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]*|\/api\/files\/[A-Za-z0-9_-]{1,64})$/;

export type ValidationResult = { ok: true } | { ok: false; reason: string };

export function validateWorkspace(data: unknown): ValidationResult {
  let nodes = 0;
  const walk = (value: unknown, depth: number, key: string): string | null => {
    if (++nodes > MAX_NODES) return 'too large';
    if (depth > MAX_DEPTH) return 'too deep';
    if (Array.isArray(value)) {
      for (const item of value) { const bad = walk(item, depth + 1, key); if (bad) return bad; }
      return null;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (k === '__proto__') return 'bad key';
        const bad = walk(v, depth + 1, k);
        if (bad) return bad;
      }
      return null;
    }
    if (ID_KEYS.has(key) || key.endsWith('Id')) {
      if (value === null || value === '' || value === undefined) return null;
      if (typeof value !== 'string' || !TOKEN.test(value)) return `bad ${key}`;
    }
    if (key === 'src' && typeof value === 'string' && value !== '' && !SAFE_SRC.test(value)) return 'bad src';
    return null;
  };
  const reason = walk(data, 0, '');
  return reason ? { ok: false, reason } : { ok: true };
}
