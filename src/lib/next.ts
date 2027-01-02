// Only same-site paths are accepted after sign-in. "//host", "/\host" and absolute URLs fall back to /me.
export function safeNext(value: string | null, fallback = '/me'): string {
  if (!value || !/^\/[A-Za-z0-9]/.test(value) || value.length > 300) return fallback;
  return value;
}

/** The switch between sign-in and sign-up keeps `next`, so an invite link survives creating an account. */
export function keepNext(links: NodeListOf<HTMLAnchorElement>): void {
  const next = new URLSearchParams(location.search).get('next');
  if (next) links.forEach((a) => (a.search = `?next=${encodeURIComponent(next)}`));
}
