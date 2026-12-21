// Strict typecheck, one folder at a time.
// src/workspace builds with strict off (tsconfig.ui.json). tsconfig.strict.json checks the same files with strict on,
// and this script fails only on errors inside the folders listed below. Add a folder once its errors are fixed;
// when every folder is listed, turn strict on in tsconfig.ui.json and delete this script.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const STRICT_FOLDERS = [
  'src/workspace/core/',
  'src/workspace/samples/',
  'src/workspace/analysis/',
  'src/workspace/shell/',
  'src/workspace/dialogs/',
  'src/workspace/events/',
  'src/workspace/project/',
  'src/workspace/export/',
  'src/workspace/trash/',
];
// Files inside a listed folder that wait for another folder: calc actions read calc/ state, which is not strict yet.
const STRICT_SKIP = ['src/workspace/events/actions/calc.ts'];

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const run = spawnSync(process.execPath, [tsc, '--noEmit', '-p', 'tsconfig.strict.json'], {
  encoding: 'utf8',
});
const lines = (run.stdout + run.stderr).split('\n');
// An error with no file (a broken config) fails the check too.
const bad = lines.filter(
  (l) =>
    /error TS\d+/.test(l) &&
    (/^error/.test(l) ||
      (STRICT_FOLDERS.some((d) => l.startsWith(d)) && !STRICT_SKIP.some((f) => l.startsWith(f)))),
);
const total = lines.filter((l) => /error TS\d+/.test(l)).length;
if (bad.length) {
  console.error(bad.join('\n'));
  console.error(`\n${bad.length} strict errors in ${STRICT_FOLDERS.join(', ')}`);
  process.exit(1);
}
console.log(`strict ok: ${STRICT_FOLDERS.join(', ')} (${total} errors left in other folders)`);
