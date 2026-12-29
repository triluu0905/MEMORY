import assert from 'node:assert/strict';
import test from 'node:test';
import { ANALYSIS_LIMITS } from '../dist-server/server/analysis-validate.js';
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';

const base = (analyses, children = []) => ({
  projects: [
    {
      id: 'p1',
      children,
      samples: [
        { id: 's1', steps: [{ id: 't1' }] },
        { id: 's2', steps: [] },
      ],
      analyses,
    },
  ],
  charts: [],
});
const good = (extra = {}) => ({
  id: 'a1',
  type: 'XRD',
  title: 'Mẫu 1',
  date: '2026-12-02',
  by: 'Lab',
  inst: 'Bruker',
  params: '5-80',
  note: '',
  files: [{ id: 'f1', name: 'x.csv', size: 10, src: '/api/files/abc_1' }],
  links: [{ sid: 's1', stepId: 't1' }],
  ...extra,
});
const ok = (analyses) => validateWorkspace(base(analyses));

test('A1 a valid analysis is accepted, and a project without analyses too', () => {
  assert.equal(ok([good()]).ok, true);
  assert.equal(ok(undefined).ok, true);
  assert.equal(ok([good({ links: [{ sid: 's2' }], files: [] })]).ok, true);
});

test('A2 unknown keys such as spectrum points or peaks are refused', () => {
  for (const key of ['data', 'peaks', 'ov', 'pts'])
    assert.equal(ok([good({ [key]: [[1, 2]] })]).ok, false, key);
  assert.equal(ok([good({ files: [{ id: 'f1', name: 'x', pts: [] }] })]).ok, false);
});

test('A3 limits on text, count, files and links', () => {
  assert.equal(ok([good({ title: 'x'.repeat(ANALYSIS_LIMITS.short + 1) })]).ok, false);
  assert.equal(ok([good({ note: 'x'.repeat(ANALYSIS_LIMITS.long + 1) })]).ok, false);
  const many = Array.from({ length: ANALYSIS_LIMITS.perProject + 1 }, (_, i) =>
    good({ id: `a${i}` }),
  );
  assert.equal(ok(many).ok, false);
  const files = Array.from({ length: ANALYSIS_LIMITS.files + 1 }, (_, i) => ({
    id: `f${i}`,
    name: 'x',
  }));
  assert.equal(ok([good({ files })]).ok, false);
  // A lab adds its own types (specs/lab-catalog T1): only the form of the text is checked.
  assert.equal(ok([good({ type: 'HPLC' })]).ok, true);
  for (const type of ['', ' ', 'x'.repeat(31), 'a\u0000b', 7])
    assert.equal(ok([good({ type })]).ok, false);
  assert.equal(ok([good({ date: '02/12/2026' })]).ok, false);
  assert.equal(ok([good(), good()]).ok, false, 'duplicate id');
});

test('A4 ids and file sources are plain', () => {
  assert.equal(ok([good({ id: 'a<1>' })]).ok, false);
  assert.equal(
    ok([good({ files: [{ id: 'f1', name: 'x', src: 'https://evil.test/x' }] })]).ok,
    false,
  );
  assert.equal(ok([good({ files: [{ id: 'f 1', name: 'x' }] })]).ok, false);
});

test('A5 links must point at samples and steps of the same project', () => {
  assert.equal(ok([good({ links: [{ sid: 'other' }] })]).ok, false);
  assert.equal(
    ok([good({ links: [{ sid: 's2', stepId: 't1' }] })]).ok,
    false,
    'step belongs to another sample',
  );
  assert.equal(ok([good({ links: [{ sid: 's1', stepId: 'nope' }] })]).ok, false);
  assert.equal(
    validateWorkspace(
      base(
        [good({ links: [{ sid: 's1' }] })],
        [
          {
            id: 'p2',
            children: [],
            samples: [],
            analyses: [good({ id: 'b1', links: [{ sid: 's1' }] })],
          },
        ],
      ),
    ).ok,
    false,
    'child project cannot link parent samples',
  );
});
