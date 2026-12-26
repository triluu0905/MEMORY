// Term consistency: "quy trình" must map to "procedure", never "process".
import fs from 'node:fs';
const map = JSON.parse(fs.readFileSync(new URL('../src/lib/language-map.json', import.meta.url), 'utf8'));
const src = fs.readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');
const bad = [];
for (const [vi, en] of Object.entries(map)) {
  if (/quy trình/i.test(vi) && /\bprocess(es)?\b/i.test(en)) bad.push(vi + ' => ' + en);
  if (/^Cách thực hiện/.test(vi) && /\bprocedure\b/i.test(en)) bad.push(vi + ' => ' + en);
}
for (const m of src.matchAll(/\[\s*'([^']*quy trình[^']*)',\s*'([^']*)',?\s*\]/gi))
  if (/\bprocess(es)?\b/i.test(m[2])) bad.push(m[1] + ' => ' + m[2]);
if (bad.length) { console.error('Term check failed:\n' + bad.join('\n')); process.exit(1); }
console.log('i18n terms ok');
