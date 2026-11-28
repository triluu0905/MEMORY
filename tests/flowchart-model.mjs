import test from 'node:test';
import assert from 'node:assert/strict';
import { addNode, moveNode, connect, deleteNode, deleteEdge, setText, swapLabel, emptyFlow, newId, History, EDIT_LIMITS, resizeNode, widthOfNode, widthRange } from '../dist-server/src/flowchart/model.js';
import { flowProblem } from '../dist-server/server/workspace-validate.js';

const ok = r => { assert.equal(r.ok, true, JSON.stringify(r)); return r; };
function sample() {
  let f = emptyFlow();
  const ids = {};
  for (const [k, t, x, y] of [['a', 'step', 0, 0], ['d', 'decision', 0, 150], ['p', 'product', 0, 300], ['s', 'step', 300, 150]]) {
    const r = ok(addNode(f, t, x, y)); f = r.flow; ids[k] = r.id;
  }
  return { f, ids };
}

test('every result of the model passes the server validator', () => {
  let { f, ids } = sample();
  assert.equal(flowProblem(f), null);
  f = ok(connect(f, ids.a, ids.d)).flow;
  f = ok(connect(f, ids.d, ids.p)).flow;
  f = ok(connect(f, ids.d, ids.s)).flow;
  f = ok(setText(f, ids.a, 'title', 'Ly tâm')).flow;
  f = ok(setText(f, ids.a, 'params', '4000 rpm')).flow;
  assert.equal(flowProblem(f), null);
  f = ok(swapLabel(f, f.edges[1].id)).flow;
  assert.equal(flowProblem(f), null);
  f = ok(deleteNode(f, ids.s)).flow;
  assert.equal(flowProblem(f), null);
});

test('decision exits are labeled yes then no, then full', () => {
  const { f, ids } = sample();
  const a = ok(connect(f, ids.d, ids.a)).flow;
  const b = ok(connect(a, ids.d, ids.s)).flow;
  assert.deepEqual(b.edges.map(e => e.label), ['yes', 'no']);
  assert.deepEqual(connect(b, ids.d, ids.p), { ok: false, error: 'decision-full' });
  // freeing the yes exit lets the next arrow take yes
  const c = ok(deleteEdge(b, b.edges[0].id)).flow;
  assert.equal(ok(connect(c, ids.d, ids.p)).flow.edges.at(-1).label, 'yes');
});

test('refused connections', () => {
  const { f, ids } = sample();
  assert.equal(connect(f, ids.a, ids.a).error, 'self');
  assert.equal(connect(f, ids.p, ids.a).error, 'product-exit');
  assert.equal(connect(f, ids.a, 'zz').error, 'missing');
  const g = ok(connect(f, ids.a, ids.s)).flow;
  assert.equal(connect(g, ids.a, ids.s).error, 'duplicate');
});

test('swapLabel flips both exits and a lone exit', () => {
  const { f, ids } = sample();
  const one = ok(connect(f, ids.d, ids.a)).flow;
  assert.equal(ok(swapLabel(one, one.edges[0].id)).flow.edges[0].label, 'no');
  const two = ok(connect(one, ids.d, ids.s)).flow;
  const sw = ok(swapLabel(two, two.edges[0].id)).flow;
  assert.deepEqual(sw.edges.map(e => e.label), ['no', 'yes']);
  assert.equal(swapLabel(f, 'nope').ok, false);
  const plain = ok(connect(f, ids.a, ids.s)).flow;
  assert.equal(swapLabel(plain, plain.edges[0].id).ok, false);
});

test('limits: 60 nodes, 120 edges, 500 characters', () => {
  let f = emptyFlow();
  for (let i = 0; i < EDIT_LIMITS.nodes; i++) f = ok(addNode(f, 'step', i * 10, 0)).flow;
  assert.equal(addNode(f, 'step', 0, 0).error, 'node-limit');
  assert.equal(flowProblem(f), null);
  let n = 0;
  outer: for (const a of f.nodes) for (const b of f.nodes) {
    if (a.id === b.id) continue;
    const r = connect(f, a.id, b.id);
    if (!r.ok) { assert.equal(r.error, 'edge-limit'); break outer; }
    f = r.flow; n++;
  }
  assert.equal(n, EDIT_LIMITS.edges);
  assert.equal(flowProblem(f), null);
  const t = ok(setText(f, f.nodes[0].id, 'title', 'x'.repeat(900))).flow;
  assert.equal(t.nodes[0].title.length, 500);
});

test('params and equipment only on steps', () => {
  const { f, ids } = sample();
  assert.equal(setText(f, ids.d, 'params', 'x').ok, false);
  assert.equal(setText(f, ids.p, 'equip', 'x').ok, false);
  assert.equal(ok(setText(f, ids.d, 'title', 'Trong?')).flow.nodes[1].title, 'Trong?');
});

test('operations never change their input; coordinates stay in range', () => {
  const { f, ids } = sample();
  const snap = JSON.stringify(f);
  moveNode(f, ids.a, 5, 5); connect(f, ids.a, ids.s); deleteNode(f, ids.a); setText(f, ids.a, 'title', 'x');
  assert.equal(JSON.stringify(f), snap);
  const m = ok(moveNode(f, ids.a, 1e9, -1e9)).flow.nodes[0];
  assert.deepEqual([m.x, m.y], [100000, -100000]);
  assert.equal(ok(moveNode(f, ids.a, 1.6, NaN)).flow.nodes[0].x, 2);
  assert.equal(flowProblem(ok(moveNode(f, ids.a, 1e9, 1e9)).flow), null);
});

test('deleting a node removes its arrows; ids are never reused while present', () => {
  let { f, ids } = sample();
  f = ok(connect(f, ids.a, ids.d)).flow;
  f = ok(connect(f, ids.s, ids.a)).flow;
  f = ok(deleteNode(f, ids.a)).flow;
  assert.equal(f.edges.length, 0);
  assert.equal(newId('n', ['n1', 'n2', 'n5']), 'n6');
  assert.equal(newId('e', []), 'e1');
});

test('history keeps 30 steps, redo is cleared by a new change', () => {
  const h = new History();
  let f = emptyFlow();
  for (let i = 0; i < 35; i++) { h.record(f); f = ok(addNode(f, 'step', i, 0)).flow; }
  assert.equal(h.size, 30);
  let undone = 0, cur = f;
  for (;;) { const p = h.undo(cur); if (!p) break; cur = p; undone++; }
  assert.equal(undone, 30);
  assert.equal(cur.nodes.length, 5);
  const back = h.redo(cur);
  assert.equal(back.nodes.length, 6);
  h.record(back);
  assert.equal(h.canRedo, false);
  const before = h.size;
  h.discardLast();
  assert.equal(h.size, before - 1);
});

test('resizing widens and narrows within the range and passes the server validator', () => {
  const { f, ids } = sample();
  let g = f;
  for (let i = 0; i < 20; i++) g = ok(resizeNode(g, ids.a, 1)).flow;
  const stepMax = widthRange('step').max;
  assert.equal(widthOfNode(g.nodes[0]), stepMax);
  assert.equal(flowProblem(g), null);
  for (let i = 0; i < 20; i++) g = ok(resizeNode(g, ids.a, -1)).flow;
  assert.equal(widthOfNode(g.nodes[0]), widthRange('step').min);
  assert.equal(flowProblem(g), null);
  assert.equal(f.nodes[0].w, undefined);
  assert.equal(resizeNode(f, 'zz', 1).ok, false);
  assert.ok(flowProblem({ ...f, nodes: [{ ...f.nodes[0], w: 5000 }] }));
  assert.ok(flowProblem({ ...f, nodes: [{ ...f.nodes[0], w: 'wide' }] }));
});
