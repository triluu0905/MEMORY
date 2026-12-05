/** Search engine rules in one place. Pure functions, so tests need no server. */

/** Pages a search engine may list. Everything else is private or has no value in search results. */
export const INDEXABLE_PATHS: ReadonlySet<string> = new Set(['/', '/index.html', '/signup.html']);

export function isIndexable(pathname: string): boolean {
  return INDEXABLE_PATHS.has(pathname);
}

/** Crawlers may read public pages only. `/api/` and the account and workspace routes stay closed. */
export function robotsTxt(origin: string): string {
  return ['User-agent: *', 'Allow: /$', 'Allow: /signup.html', 'Disallow: /api/', 'Disallow: /', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
}

export function sitemapXml(origin: string): string {
  const urls = [`${origin}/`, `${origin}/signup.html`];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`;
}

/** The landing page carries the real origin only at serve time, because the domain is a deployment setting. */
export const ORIGIN_PLACEHOLDER = '__APP_ORIGIN__';
export const withOrigin = (html: string, origin: string): string => html.split(ORIGIN_PLACEHOLDER).join(origin);
