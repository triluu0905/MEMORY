import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { isIndexable, robotsTxt, sitemapXml, withOrigin } from '../dist-server/server/seo.js';

// D-34: search engine rules (SEO1 to SEO5).
test('SEO1 only the landing page and sign-up are indexable', () => {
  for (const ok of ['/', '/index.html', '/signup.html']) assert.equal(isIndexable(ok), true, ok);
  for (const no of ['/login.html', '/me', '/me/members', '/some-lab', '/some-lab/main', '/admin.html', '/verify-email.html', '/api/health']) assert.equal(isIndexable(no), false, no);
});

test('SEO2 robots.txt closes the api and points to the sitemap on the configured origin', () => {
  const text = robotsTxt('https://memory.example');
  assert.match(text, /Disallow: \/api\//);
  assert.match(text, /Sitemap: https:\/\/memory\.example\/sitemap\.xml/);
  assert.match(text, /Allow: \/\$/);
});

test('SEO3 sitemap lists only indexable pages with absolute urls', () => {
  const xml = sitemapXml('https://memory.example');
  assert.match(xml, /<loc>https:\/\/memory\.example\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/memory\.example\/signup\.html<\/loc>/);
  assert.equal((xml.match(/<loc>/g) || []).length, 2);
  assert.doesNotMatch(xml, /\/(login|admin|me)[.\/<]/);
});

test('SEO4 the landing page has description, canonical and share tags with the origin placeholder', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] || '';
  assert.ok(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert.match(html, /<link rel="canonical" href="__APP_ORIGIN__\/">/);
  for (const tag of ['og:title', 'og:description', 'og:url', 'og:type']) assert.ok(html.includes(`property="${tag}"`), tag);
  const filled = withOrigin(html, 'https://memory.example');
  assert.ok(!filled.includes('__APP_ORIGIN__'));
  assert.match(filled, /<link rel="canonical" href="https:\/\/memory\.example\/">/);
});
