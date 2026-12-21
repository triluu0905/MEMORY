// Only same-site paths are accepted after sign-in. "//host", "/\host" and absolute URLs fall back to /me.
export function safeNext(value: string | null, fallback = '/me'): string {
  if (!value || !/^\/[A-Za-z0-9]/.test(value) || value.length > 300) return fallback;
  return value;
}
