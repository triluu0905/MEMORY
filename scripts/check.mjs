// One command for every check that needs no database: npm run check.
// Runs all steps even when one fails, then lists each result, so one red step does not hide the others.
import { spawnSync } from 'node:child_process';

const steps = [
  ['format', 'npm run -s format:check'],
  ['types', 'npm run -s typecheck'],
  ['i18n', 'npm run -s check:i18n'],
  ['unit', 'npm run -s test:unit'],
  ['build', 'npx vite build --logLevel error'],
];
const results = [];
for (const [name, cmd] of steps) {
  const t = Date.now();
  const r = spawnSync(cmd, { shell: true, encoding: 'utf8' });
  const out = `${r.stdout}${r.stderr}`;
  results.push({ name, ok: r.status === 0, sec: ((Date.now() - t) / 1000).toFixed(1) });
  if (r.status !== 0) {
    // Show only the lines that name the problem.
    const lines = out
      .split('\n')
      .filter((l) => /^not ok|^\s+error:|^\[warn\]|error TS|strict errors|^\s+\d+: '/.test(l));
    console.log(`\n--- ${name} failed:\n${lines.slice(0, 25).join('\n')}`);
  }
}
console.log(
  '\n' + results.map((r) => `${r.ok ? 'ok  ' : 'FAIL'} ${r.name.padEnd(7)} ${r.sec}s`).join('\n'),
);
process.exit(results.every((r) => r.ok) ? 0 : 1);
