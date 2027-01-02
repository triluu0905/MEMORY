import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);

// The server sends script-src 'self', so a browser silently skips any script written inside a page.
test('no page carries an inline script', () => {
  const pages = readdirSync(root).filter((name) => name.endsWith('.html'));
  assert.ok(pages.length > 5);
  for (const page of pages) {
    const html = readFileSync(new URL(page, root), 'utf8');
    for (const [, attributes] of html.matchAll(/<script\b([^>]*)>/g))
      assert.match(attributes, /\ssrc=|type="application\/ld\+json"/, page);
    assert.doesNotMatch(html, /<[^>]+\son[a-z]+=["']/, `${page}: inline event handler`);
  }
});
