import assert from 'node:assert/strict';
import test from 'node:test';
import { FLOW_LIMITS, flowProblem, validateWorkspace } from '../dist-server/server/workspace-validate.js';

const node = (id, type = 'step', extra = {}) => ({ id, type, x: 10, y: 20, title: id, ...extra });
const edge = (id, fromId, toId, label = '') => ({ id, fromId, toId, label });
const flow = (nodes, edges = []) => ({ v: 1, nodes, edges });
const workspace = value => ({ projects: [{ id: 'p1', children: [{ id: 'p2', children: [], samples: [{ id: 's1', steps: [], flow: value }] }], samples: [] }], charts: [] });

test('F6 a realistic flowchart is accepted: steps, a decision with a loop, a merge, a product', () => {
  const ok = flow(
    [node('a', 'step', { params: 'pH 7\n25 C', equip: 'Máy ly tâm' }), node('b', 'decision', { title: 'Đạt pH?' }), node('c'), node('d', 'step'), node('e', 'product')],
    [edge('e1', 'a', 'b'), edge('e2', 'b', 'c', 'yes'), edge('e3', 'b', 'a', 'no'), edge('e4', 'c', 'd'), edge('e5', 'a', 'd'), edge('e6', 'd', 'e')]
  );
  assert.equal(flowProblem(ok), null);
  assert.equal(validateWorkspace(workspace(ok)).ok, true);
  assert.equal(flowProblem(flow([])), null);
});

test('F6 node rules: types, product has no outgoing edge, params only on steps', () => {
  assert.notEqual(flowProblem(flow([node('a', 'circle')])), null);
  assert.notEqual(flowProblem(flow([node('a'), node('p', 'product')], [edge('e', 'p', 'a')])), null);
  assert.notEqual(flowProblem(flow([node('d', 'decision', { params: 'x' })])), null);
  assert.equal(flowProblem(flow([node('d', 'decision', { params: '' })])), null);
});

test('F7 edge rules: self loop, duplicate, missing node, third decision exit, repeated or missing labels', () => {
  const two = [node('a'), node('b')];
  assert.notEqual(flowProblem(flow(two, [edge('e', 'a', 'a')])), null);
  assert.notEqual(flowProblem(flow(two, [edge('e1', 'a', 'b'), edge('e2', 'a', 'b')])), null);
  assert.notEqual(flowProblem(flow(two, [edge('e1', 'a', 'zzz')])), null);
  assert.notEqual(flowProblem(flow(two, [edge('e1', 'a', 'b'), edge('e1', 'b', 'a')])), null, 'duplicate edge id');
  const decision = [node('d', 'decision'), node('a'), node('b'), node('c')];
  assert.equal(flowProblem(flow(decision, [edge('e1', 'd', 'a', 'yes'), edge('e2', 'd', 'b', 'no')])), null);
  assert.notEqual(flowProblem(flow(decision, [edge('e1', 'd', 'a', 'yes'), edge('e2', 'd', 'b', 'no'), edge('e3', 'd', 'c', 'no')])), null);
  assert.notEqual(flowProblem(flow(decision, [edge('e1', 'd', 'a', 'yes'), edge('e2', 'd', 'b', 'yes')])), null);
  assert.notEqual(flowProblem(flow(decision, [edge('e1', 'd', 'a')])), null);
  assert.notEqual(flowProblem(flow(two, [edge('e1', 'a', 'b', 'yes')])), null);
  assert.notEqual(flowProblem(flow(two, [edge('e1', 'a', 'b', 'maybe')])), null);
});

test('F13 malformed data is refused', () => {
  for (const bad of [null, [], 'x', { v: 2, nodes: [], edges: [] }, { v: 1, nodes: {}, edges: [] }, { v: 1, nodes: [], edges: [], extra: 1 }]) {
    assert.notEqual(flowProblem(bad), null, JSON.stringify(bad));
  }
  const badNodes = [
    node('a', 'step', { x: '10' }), node('a', 'step', { x: NaN }), node('a', 'step', { y: Infinity }), node('a', 'step', { x: FLOW_LIMITS.coordinate + 1 }),
    node('a', 'step', { title: 5 }), node('a', 'step', { title: 'x'.repeat(FLOW_LIMITS.text + 1) }), node('a', 'step', { params: 'x'.repeat(FLOW_LIMITS.text + 1) }),
    node('a', 'step', { extra: true }), node('a b'), node('a"b'), node('<x>'), node('a'.repeat(65)), { type: 'step', x: 0, y: 0 }, 'not an object'
  ];
  for (const bad of badNodes) assert.notEqual(flowProblem(flow([bad])), null, JSON.stringify(bad));
  assert.notEqual(flowProblem(flow([node('a'), node('a')])), null, 'duplicate node id');
  assert.equal(flowProblem(flow([node('a', 'step', { title: 'x'.repeat(FLOW_LIMITS.text) })])), null);
  assert.notEqual(flowProblem(flow([node('a')], [{ id: 'e', fromId: 'a', toId: 'a"x', label: '' }])), null);
});

test('F10 size limits', () => {
  const many = count => Array.from({ length: count }, (_, i) => node(`n${i}`));
  assert.equal(flowProblem(flow(many(FLOW_LIMITS.nodes))), null);
  assert.notEqual(flowProblem(flow(many(FLOW_LIMITS.nodes + 1))), null);
  const nodes = many(20);
  const edges = [];
  for (let i = 0; i < nodes.length && edges.length <= FLOW_LIMITS.edges; i += 1) for (let j = 0; j < nodes.length && edges.length <= FLOW_LIMITS.edges; j += 1) if (i !== j) edges.push(edge(`e${edges.length}`, `n${i}`, `n${j}`));
  assert.equal(flowProblem(flow(nodes, edges.slice(0, FLOW_LIMITS.edges))), null);
  assert.notEqual(flowProblem(flow(nodes, edges.slice(0, FLOW_LIMITS.edges + 1))), null);
});

test('F14 text with markup is stored as plain text and does not break validation', () => {
  const hostile = '<img src=x onerror=alert(1)>"\'`</script>';
  assert.equal(flowProblem(flow([node('a', 'step', { title: hostile, params: hostile, equip: hostile })])), null);
});

test('F13 flow inside nested projects is checked, other places are ignored', () => {
  assert.equal(validateWorkspace(workspace(flow([node('a', 'circle')]))).ok, false);
  assert.equal(validateWorkspace(workspace(undefined)).ok, true);
  assert.equal(validateWorkspace({ projects: [{ id: 'p1', samples: [{ id: 's1', flow: { v: 1, nodes: [{ id: 'bad id', type: 'step', x: 0, y: 0 }], edges: [] } }] }], charts: [] }).ok, false);
});

test('F40 start and separation nodes are accepted, with text only on steps', () => {
  assert.equal(flowProblem(flow([node('a', 'start', { title: 'Hạt' }), node('b', 'separation', { title: 'Lọc' }), node('c', 'product')], [edge('e1', 'a', 'b'), edge('e2', 'b', 'c')])), null);
  assert.notEqual(flowProblem(flow([node('a', 'start', { params: 'x' })])), null);
  assert.notEqual(flowProblem(flow([node('a', 'separation', { equip: 'x' })])), null);
});
