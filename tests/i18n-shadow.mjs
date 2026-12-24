/* The first matching pattern wins, so a general one listed early steals the sentence of a specific one
 * ("Quá hạn 2 ngày" came out as "Quá hạn 2 days"). Coverage checks cannot see that: feed every pattern
 * its own sentence, in both directions, and require its own translation back. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');
const start = source.indexOf('[', source.indexOf('=', source.indexOf('const patternPairs')));
const literal = source.slice(start, source.indexOf('\n];', start) + 2);
const pairs = new Function(`return ${ts.transpile(literal).trim().replace(/;$/, '')}`)();

const TOKEN = /\{[t#]?\d+\}/g;
const fill = (text) =>
  text.replace(TOKEN, (t) => (t[1] === '#' ? '7' : `x${t.replace(/\D/g, '')}`));
const compile = (from, to) => ({
  regex: new RegExp(
    '^' +
      from
        .split(/(\{[t#]?\d+\})/)
        .map((part, i) =>
          i % 2
            ? part[1] === '#'
              ? '(\\d+)'
              : '(.+?)'
            : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        )
        .join('') +
      '$',
  ),
  order: (from.match(TOKEN) ?? []).map((t) => t.replace(/\D/g, '')),
  to,
});
const apply = (value, patterns) => {
  for (const p of patterns) {
    const m = p.regex.exec(value);
    if (!m) continue;
    return p.to.replace(TOKEN, (t) => m[p.order.indexOf(t.replace(/\D/g, '')) + 1] ?? '');
  }
};

for (const [name, from, to] of [
  ['vi to en', 0, 1],
  ['en to vi', 1, 0],
]) {
  test(`no translation pattern is shadowed, ${name}`, () => {
    assert.ok(pairs.length > 50, 'pattern list not found in i18n.ts');
    const patterns = pairs.map((p) => compile(p[from], p[to]));
    // Two pairs with the same source sentence are one choice, not a shadow.
    const bad = pairs
      .filter((p, i) => pairs.findIndex((q) => q[from] === p[from]) === i)
      .map((p) => ({ in: fill(p[from]), want: fill(p[to]), got: apply(fill(p[from]), patterns) }))
      .filter((r) => r.got !== r.want);
    assert.deepEqual(bad, []);
  });
}
