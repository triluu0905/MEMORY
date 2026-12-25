import test from 'node:test';
import assert from 'node:assert/strict';
import { addNode, moveNode, connect, deleteNode, deleteEdge, setText, swapLabel, emptyFlow, newId, History, EDIT_LIMITS, resizeNode, resizeText, widthOfNode, widthRange, copyNodes, pasteSnippet, deleteNodes, autoLayout, moveNodes, reconnectEdge, setEdgeBend, flowFromSteps, stepsFromFlow, syncSteps } from '../dist-server/src/flowchart/model.js';
import { flowProblem, validateWorkspace } from '../dist-server/server/workspace-validate.js';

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

test('F26 copy and paste: boxes and the arrows between them get new ids, outside arrows are left behind', () => {
  let f = emptyFlow();
  const ids = [];
  for (let i = 0; i < 3; i++) { const r = ok(addNode(f, 'step', i * 10, i * 100)); f = r.flow; ids.push(r.id); }
  f = ok(connect(f, ids[0], ids[1])).flow;
  f = ok(connect(f, ids[1], ids[2])).flow;
  const snip = copyNodes(f, [ids[0], ids[1]]);
  assert.equal(snip.nodes.length, 2);
  assert.equal(snip.edges.length, 1, 'only the arrow with both ends inside');
  const r = ok(pasteSnippet(f, snip, 40, 40));
  assert.equal(r.flow.nodes.length, 5);
  assert.equal(r.flow.edges.length, 3);
  assert.equal(new Set(r.flow.nodes.map(n => n.id)).size, 5, 'ids stay unique');
  const pasted = r.flow.edges.at(-1);
  assert.ok(r.ids.includes(pasted.fromId) && r.ids.includes(pasted.toId));
  assert.equal(r.flow.nodes.find(n => n.id === r.ids[0]).x, 40);
  assert.equal(flowProblem(r.flow), null, 'the server accepts the pasted flow');
  assert.equal(f.nodes.length, 3, 'input is not changed');
  assert.equal(copyNodes(f, []), null);
});

test('F26 paste stops at the box limit; group delete and move work together', () => {
  let f = emptyFlow();
  for (let i = 0; i < EDIT_LIMITS.nodes; i++) f = ok(addNode(f, 'step', i, i)).flow;
  const snip = copyNodes(f, [f.nodes[0].id]);
  assert.deepEqual(pasteSnippet(f, snip, 1, 1), { ok: false, error: 'node-limit' });
  const a = f.nodes[0].id, b = f.nodes[1].id;
  const moved = ok(moveNodes(f, [a, b], 5, -5)).flow;
  assert.equal(moved.nodes[0].x, f.nodes[0].x + 5);
  assert.equal(moved.nodes[1].y, f.nodes[1].y - 5);
  assert.equal(moved.nodes[2].x, f.nodes[2].x);
  assert.equal(ok(deleteNodes(f, [a, b])).flow.nodes.length, EDIT_LIMITS.nodes - 2);
});

test('F28 auto-layout: top to bottom, Yes under the decision, No to its right, loops do not lift boxes', () => {
  // Scrambled positions on purpose.
  let { f, ids } = sample(); // a (step) -> d (decision) -> p (yes), d -> s (no)
  f = ok(connect(f, ids.a, ids.d)).flow;
  f = ok(connect(f, ids.d, ids.s)).flow; // first edge from d is "yes"
  f = ok(connect(f, ids.d, ids.p)).flow; // second is "no"
  f = ok(moveNode(f, ids.a, 500, 400)).flow;
  f = ok(moveNode(f, ids.s, -300, -50)).flow;
  const yes = f.edges.find(e => e.fromId === ids.d && e.label === 'yes').toId;
  const no = f.edges.find(e => e.fromId === ids.d && e.label === 'no').toId;
  const r = ok(autoLayout(f));
  const at = id => r.flow.nodes.find(n => n.id === id);
  assert.ok(at(ids.a).y < at(ids.d).y, 'start above decision');
  assert.ok(at(ids.d).y < at(yes).y && at(ids.d).y < at(no).y, 'exits below decision');
  assert.ok(at(yes).x < at(no).x, 'Yes left of No');
  assert.equal(at(ids.a).x, at(ids.d).x, 'a straight chain keeps one column');
  assert.equal(flowProblem(r.flow), null, 'the server accepts the result');
  assert.equal(f.nodes.find(n => n.id === ids.a).x, 500, 'input is not changed');
  // Same top-left corner as before.
  const left = fl => Math.min(...fl.nodes.map(n => n.x - widthOfNode(n) / 2));
  assert.equal(Math.round(left(r.flow)), Math.round(left(f)));
  // Running it twice changes nothing more.
  assert.deepEqual(ok(autoLayout(r.flow)).flow, r.flow);
});

test('F28 auto-layout: a loop back, a selected group, loose boxes and too few boxes', () => {
  let f = emptyFlow();
  const id = [];
  for (let i = 0; i < 4; i++) { const r = ok(addNode(f, 'step', i * 10, 0)); f = r.flow; id.push(r.id); }
  f = ok(connect(f, id[0], id[1])).flow;
  f = ok(connect(f, id[1], id[2])).flow;
  f = ok(connect(f, id[2], id[0])).flow; // loop back
  const r = ok(autoLayout(f));
  const y = i => r.flow.nodes.find(n => n.id === id[i]).y;
  assert.ok(y(0) < y(1) && y(1) < y(2), 'the loop does not reverse the order');
  const xs = r.flow.nodes.map(n => n.x);
  assert.ok(new Set(xs).size > 1, 'the loose box id[3] sits beside the chain, not on it');
  // Only the picked group moves.
  const g = ok(autoLayout(f, [id[0], id[1]]));
  assert.deepEqual(g.flow.nodes.find(n => n.id === id[2]), f.nodes.find(n => n.id === id[2]));
  assert.deepEqual(g.flow.nodes.find(n => n.id === id[3]), f.nodes.find(n => n.id === id[3]));
  assert.deepEqual(autoLayout(f, [id[0]]), { ok: false, error: 'missing' });
  assert.deepEqual(autoLayout(emptyFlow()), { ok: false, error: 'missing' });
  // No two boxes overlap after layout.
  const nodes = r.flow.nodes;
  for (const a of nodes) for (const b of nodes) {
    if (a.id < b.id) assert.ok(Math.abs(a.x - b.x) >= (widthOfNode(a) + widthOfNode(b)) / 2 || Math.abs(a.y - b.y) >= 60, 'no overlap');
  }
});

test('F30 an arrow can move one end to another box and keeps the connect rules', () => {
  let { f, ids } = sample();
  f = ok(connect(f, ids.a, ids.d)).flow;
  f = ok(connect(f, ids.d, ids.p)).flow;
  f = ok(connect(f, ids.d, ids.s)).flow; // d: yes -> p, no -> s
  const toP = f.edges.find(e => e.toId === ids.p);
  // moving the end of the "yes" arrow from p to s collides with the existing d>s arrow
  assert.equal(reconnectEdge(f, toP.id, 'to', ids.s).error, 'duplicate');
  assert.equal(reconnectEdge(f, toP.id, 'to', ids.d).error, 'self');
  // end to a free box works and keeps the label
  const a2 = ok(addNode(f, 'step', 600, 300)); f = a2.flow;
  const moved = ok(reconnectEdge(f, toP.id, 'to', a2.id)).flow;
  const e1 = moved.edges.find(e => e.id === toP.id);
  assert.equal(e1.toId, a2.id); assert.equal(e1.label, 'yes');
  assert.equal(flowProblem(moved), null);
  // start end: a product cannot be a source; a step source drops the label; a full decision refuses
  const toS = f.edges.find(e => e.toId === ids.s);
  assert.equal(reconnectEdge(f, toS.id, 'from', ids.p).error, 'product-exit');
  assert.equal(reconnectEdge(f, toS.id, 'from', ids.a).error, undefined);
  const fromStep = ok(reconnectEdge(f, toS.id, 'from', ids.a)).flow.edges.find(e => e.id === toS.id);
  assert.equal(fromStep.label, ''); assert.equal(fromStep.fromId, ids.a);
  assert.equal(flowProblem(ok(reconnectEdge(f, toS.id, 'from', ids.a)).flow), null);
  assert.equal(reconnectEdge(f, 'nope', 'to', ids.a).error, 'missing');
  // input is never changed
  assert.equal(f.edges.find(e => e.id === toP.id).toId, ids.p);
});

test('F30 a decision source gets the free Yes/No when an arrow is moved onto it', () => {
  let { f, ids } = sample();
  f = ok(connect(f, ids.d, ids.p)).flow;           // yes
  const x = ok(addNode(f, 'step', 600, 0)); f = x.flow;
  f = ok(connect(f, ids.a, x.id)).flow;            // plain arrow
  const plain = f.edges.find(e => e.fromId === ids.a);
  const r = ok(reconnectEdge(f, plain.id, 'from', ids.d)).flow.edges.find(e => e.id === plain.id);
  assert.equal(r.label, 'no');
  assert.equal(flowProblem(ok(reconnectEdge(f, plain.id, 'from', ids.d)).flow), null);
});

test('F30 setEdgeBend stores, clears and passes the server validator; auto-layout and reconnect drop it', () => {
  let { f, ids } = sample();
  f = ok(connect(f, ids.a, ids.p)).flow;
  const id = f.edges[0].id;
  const bent = ok(setEdgeBend(f, id, 77.4)).flow;
  assert.equal(bent.edges[0].bend, 77);
  assert.equal(flowProblem(bent), null);
  assert.equal(f.edges[0].bend, undefined);
  assert.equal('bend' in ok(setEdgeBend(bent, id, null)).flow.edges[0], false);
  assert.equal(setEdgeBend(f, 'zz', 1).error, 'missing');
  assert.equal('bend' in ok(autoLayout(bent)).flow.edges[0], false);
  assert.equal('bend' in ok(reconnectEdge(bent, id, 'to', ids.s)).flow.edges[0], false);
  const bad = JSON.parse(JSON.stringify(bent)); bad.edges[0].bend = 'x';
  assert.notEqual(flowProblem(bad), null);
});

test('F31 flowFromSteps chains steps top to bottom, stepsFromFlow reads them back and the validator accepts it', () => {
  const f = flowFromSteps(['A', 'B', 'C']);
  assert.equal(f.nodes.length, 3);
  assert.equal(f.edges.length, 2);
  assert.equal(flowProblem(f), null);
  assert.deepEqual(stepsFromFlow(f).map(x => x.title), ['A', 'B', 'C']);
  const g = flowFromSteps([{ id: 's1', title: 'A' }, { id: 's2', title: 'B' }]);
  assert.deepEqual(g.nodes.map(n => n.stepId), ['s1', 's2']);
  assert.equal(flowProblem(g), null);
  assert.equal(flowFromSteps([]).nodes.length, 0);
  assert.equal(flowFromSteps(Array.from({ length: 80 }, (_, i) => String(i))).nodes.length, EDIT_LIMITS.nodes);
});

test('F32 server validates process.flow like sample.flow', () => {
  const proc = flow => ({ projects: [{ id: 'p1', processes: [{ id: 'pr1', flow }] }], charts: [] });
  assert.equal(validateWorkspace(proc(flowFromSteps(['A', 'B']))).ok, true);
  assert.equal(validateWorkspace(proc({ v: 1, nodes: 'x', edges: [] })).ok, false);
});

test('F34 server validates project.flows (free diagrams)', () => {
  const free = flow => ({ projects: [{ id: 'p1', flows: [{ id: 'f1', name: 'X', flow }] }], charts: [] });
  assert.equal(validateWorkspace(free(flowFromSteps(['A', 'B']))).ok, true);
  assert.equal(validateWorkspace(free({ v: 1, nodes: 'x', edges: [] })).ok, false);
});

test('F33 syncSteps: step title wins, a missing step unlinks, box edits flow back, paste drops the link', () => {
  const g = flowFromSteps([{ id: 's1', title: 'A' }, { id: 's2', title: 'B' }]);
  const a = syncSteps(g, [{ id: 's1', title: 'A2' }, { id: 's2', title: 'B' }]);
  assert.equal(a.flow.nodes.find(n => n.stepId === 's1').title, 'A2');
  assert.equal(a.changed, 1);
  const b = syncSteps(g, [{ id: 's1', title: 'A' }]);
  assert.equal(b.flow.nodes.filter(n => n.stepId).length, 1);
  const edited = ok(setText(g, g.nodes[0].id, 'title', 'Renamed')).flow;
  const c = syncSteps(edited, [{ id: 's1', title: 'A' }, { id: 's2', title: 'B' }], true);
  assert.deepEqual(c.renames, [{ id: 's1', title: 'Renamed' }]);
  const snip = copyNodes(g, [g.nodes[0].id]);
  const pasted = ok(pasteSnippet(g, snip, 10, 10)).flow;
  assert.equal(pasted.nodes.filter(n => n.stepId === 's1').length, 1);
  const bad = JSON.parse(JSON.stringify(g)); bad.nodes[0].stepId = 'a b';
  assert.notEqual(flowProblem(bad), null);
  const dec = ok(addNode(g, 'decision', 0, 0)).flow; dec.nodes[dec.nodes.length - 1].stepId = 's9';
  assert.notEqual(flowProblem(dec), null);
});

test('text size steps by about 15 percent, stays in range, and passes the server validator', () => {
  const { f, ids } = sample();
  let g = ok(resizeText(f, [ids.a], 1)).flow;
  assert.equal(g.nodes.find(n => n.id === ids.a).fs, 12.9);
  assert.equal(g.nodes.find(n => n.id === ids.s).fs, undefined);
  assert.equal(flowProblem(g), null);
  for (let i = 0; i < 30; i++) g = ok(resizeText(g, [ids.a], 1)).flow;
  assert.equal(g.nodes.find(n => n.id === ids.a).fs, 32);
  for (let i = 0; i < 40; i++) g = ok(resizeText(g, [ids.a], -1)).flow;
  assert.equal(g.nodes.find(n => n.id === ids.a).fs, 8);
  assert.equal(resizeText(f, ['nope'], 1).ok, false);
  const bad = structuredClone(g); bad.nodes[0].fs = 99;
  assert.match(flowProblem(bad), /text size/);
});

test('alignColumn straightens single-exit chains and aligns a picked group', async () => {
  const { alignColumn } = await import('../dist-server/src/flowchart/model.js');
  const node = (id, x, y) => ({ id, type: 'step', x, y, title: id, params: '', equip: '' });
  const flow = { v: 1, nodes: [node('a', 100, 0), node('b', 124, 100), node('c', 80, 200)], edges: [
    { id: 'e1', fromId: 'a', toId: 'b', label: '' }, { id: 'e2', fromId: 'b', toId: 'c', label: '', bend: 150 }] };
  const chain = alignColumn(flow);
  assert.ok(chain.ok);
  assert.deepEqual(chain.flow.nodes.map(n => n.x), [100, 100, 100]);
  assert.equal(chain.flow.edges[1].bend, undefined);
  assert.equal(alignColumn(chain.flow).ok, false);
  const group = alignColumn(flow, ['b', 'c']);
  assert.deepEqual(group.flow.nodes.map(n => n.x), [100, 124, 124]);
  const fork = { ...flow, edges: [...flow.edges, { id: 'e3', fromId: 'a', toId: 'c', label: '' }] };
  assert.equal(alignColumn(fork).ok, false);
});
