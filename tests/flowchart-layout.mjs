import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildScene, routeEdge, routeEdgeFull, edgePath, flowIsEmpty, flowReadable, wrapText } from '../dist-server/src/flowchart/layout.js';

const measure = text => text.length * 7;
const labels = { yes: 'Có', no: 'Không', step: 'Bước', decision: 'Quyết định', product: 'Sản phẩm', to: 'nối tới', empty: '(trống)' };
const n = (id, type, x, y, extra = {}) => ({ id, type, x, y, title: id, params: '', equip: '', ...extra });
const e = (id, fromId, toId, label = '') => ({ id, fromId, toId, label });
const flow = (nodes, edges = []) => ({ v: 1, nodes, edges });

test('F16 wrapText keeps breaks, wraps words and splits a word longer than the line', () => {
  assert.deepEqual(wrapText('a b', 100, measure), ['a b']);
  assert.deepEqual(wrapText('a\nb', 100, measure), ['a', 'b']);
  assert.deepEqual(wrapText('aaaa bbbb', 40, measure), ['aaaa', 'bbbb']);
  const long = wrapText('x'.repeat(30), 70, measure);
  assert.ok(long.length > 1 && long.every(line => measure(line) <= 70) && long.join('') === 'x'.repeat(30));
  assert.deepEqual(wrapText('', 50, measure), ['']);
});

test('F14 box height grows with text and no line is cut', () => {
  const short = buildScene(flow([n('a', 'step', 0, 0)]), labels, measure).nodes[0];
  const title = 'Ly tâm ở tốc độ cao trong thời gian dài để tách pha dầu khỏi pha nước '.repeat(3);
  const tall = buildScene(flow([n('a', 'step', 0, 0, { title })]), labels, measure).nodes[0];
  assert.ok(tall.h > short.h);
  assert.ok(tall.lines.length > 3);
  assert.ok(tall.lines.every(l => measure(l.text) <= tall.w - 24));
  assert.equal(tall.lines.map(l => l.text).join(' ').replace(/\s+/g, ' ').trim(), title.trim());
  const dec = buildScene(flow([n('d', 'decision', 0, 0, { title })]), labels, measure).nodes[0];
  assert.ok(dec.lines.length * 14.4 * 2 <= dec.h);
});

test('F8 params go left, equipment goes right, only on step nodes', () => {
  const [step] = buildScene(flow([n('a', 'step', 100, 50, { params: 'pH 7\n25 C', equip: 'Ly tâm' })]), labels, measure).nodes;
  assert.equal(step.params.anchor, 'end');
  assert.equal(step.equip.anchor, 'start');
  assert.ok(step.params.lines[0].x < step.cx - step.w / 2);
  assert.ok(step.equip.lines[0].x > step.cx + step.w / 2);
  assert.equal(step.params.lines.length, 2);
  const [blank] = buildScene(flow([n('a', 'step', 0, 0, { params: '  ' })]), labels, measure).nodes;
  assert.equal(blank.params, null);
  const [dec] = buildScene(flow([n('d', 'decision', 0, 0, { params: 'x', equip: 'y' })]), labels, measure).nodes;
  assert.equal(dec.params, null);
  assert.equal(dec.equip, null);
});

test('F8 arrows start and end on the node outline and carry yes/no labels', () => {
  const scene = buildScene(flow(
    [n('a', 'step', 0, 0), n('d', 'decision', 0, 200), n('p', 'product', 400, 200)],
    [e('1', 'a', 'd'), e('2', 'd', 'p', 'yes')]), labels, measure);
  const [first, second] = scene.edges;
  const a = scene.nodes[0], d = scene.nodes[1];
  assert.equal(first.x1, 0);
  assert.equal(first.y1, a.h / 2);
  assert.equal(first.y2, 200 - d.h / 2);
  assert.equal(first.label, '');
  assert.equal(second.label, 'Có');
  assert.ok(second.x1 > 0 && second.x1 <= d.w / 2);
  assert.ok(second.x2 < 400);
});

test('F10 loops and merges draw; overlapping, self and dangling edges are skipped without throwing', () => {
  const nodes = [n('a', 'step', 0, 0), n('b', 'step', 0, 200), n('c', 'step', 5, 5)];
  const scene = buildScene(flow(nodes, [e('1', 'a', 'b'), e('2', 'b', 'a'), e('3', 'a', 'c'), e('4', 'a', 'a'), e('5', 'a', 'zz')]), labels, measure);
  assert.deepEqual(scene.edges.map(x => x.id), ['1', '2']);
});

test('F15 bounds contain every box, side text and label', () => {
  const scene = buildScene(flow(
    [n('a', 'step', 0, 0, { params: 'một dòng thông số khá dài', equip: 'thiết bị' }), n('d', 'decision', 300, 300)],
    [e('1', 'a', 'd', 'no')]), labels, measure);
  const { x, y, w, h } = scene.bounds;
  for (const node of scene.nodes) {
    assert.ok(node.cx - node.w / 2 >= x && node.cx + node.w / 2 <= x + w);
    assert.ok(node.cy - node.h / 2 >= y && node.cy + node.h / 2 <= y + h);
    for (const side of [node.params, node.equip]) if (side) for (const l of side.lines) assert.ok(l.x >= x && l.x <= x + w);
  }
});

test('F18 accessible names say type, number, title and where it connects', () => {
  const scene = buildScene(flow([n('a', 'step', 0, 0, { title: 'Ly tâm' }), n('b', 'step', 0, 200, { title: '' })], [e('1', 'a', 'b')]), labels, measure);
  assert.equal(scene.nodes[0].aria, 'Bước 1: Ly tâm, nối tới Bước 2');
  assert.equal(scene.nodes[1].aria, 'Bước 2: (trống)');
});

test('F14 hostile text stays a plain string in the scene', () => {
  const evil = '<img src=x onerror=alert(1)></text><script>alert(2)</script>';
  const scene = buildScene(flow([n('a', 'step', 0, 0, { title: evil, params: evil, equip: evil })]), labels, measure);
  const joined = s => s.lines.map(l => l.text).join('');
  assert.ok(joined(scene.nodes[0]).includes('<img'));
  assert.ok(joined(scene.nodes[0].params).includes('<script>'));
});

test('F14 the renderer never writes user text through innerHTML', () => {
  for (const file of ['render.ts', 'export.ts', 'view.ts']) {
    const source = readFileSync(new URL(`../src/flowchart/${file}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(source), file);
  }
});

test('F21 the flowchart code uses no browser alert, prompt or confirm', () => {
  for (const file of ['render.ts', 'export.ts', 'view.ts', 'model.ts', 'layout.ts']) {
    const source = readFileSync(new URL(`../src/flowchart/${file}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.equal(/(^|[^.\w])(alert|prompt|confirm)\s*\(/m.test(source), false, file);
    assert.equal(/setAttribute\(\s*['"]on|<\w+[^>]*\son\w+\s*=/i.test(source), false, `${file}: inline handler`);
  }
});

test('F20 damaged or empty data is reported, not thrown', () => {
  for (const bad of [null, 5, 'x', {}, { v: 2, nodes: [], edges: [] }, { v: 1, nodes: [{ id: 'a', type: 'x', x: 0, y: 0, title: '' }], edges: [] },
    { v: 1, nodes: [{ id: 'a', type: 'step', x: 'q', y: 0, title: '' }], edges: [] }, { v: 1, nodes: {}, edges: [] }]) {
    assert.equal(flowReadable(bad), false);
    assert.deepEqual(buildScene(bad, labels, measure).nodes, []);
  }
  assert.equal(flowIsEmpty(undefined), true);
  assert.equal(flowIsEmpty(flow([])), true);
  assert.equal(flowIsEmpty(flow([n('a', 'step', 0, 0)])), false);
  assert.equal(buildScene(flow([]), labels, measure).bounds.w, 0);
});

test('F10 a loop back between two nodes does not draw on top of the forward arrow', () => {
  const scene = buildScene(flow([n('a', 'step', 0, 0), n('b', 'step', 0, 200)], [e('1', 'a', 'b'), e('2', 'b', 'a')]), labels, measure);
  assert.notDeepEqual(scene.edges[0].pts, scene.edges[1].pts);
  const [fwd, back] = scene.edges;
  assert.equal(fwd.pts.length, 2, 'forward arrow is one straight run');
  assert.ok(back.pts.every(([x]) => x >= 0), 'loop goes out to the right of both boxes');
  assert.ok(Math.max(...back.pts.map(p => p[0])) > 110, 'and clear of the box edge');
});

test('F29 every arrow is made of horizontal and vertical runs and ends on box sides', () => {
  const scene = buildScene(flow(
    [n('a', 'step', 0, 0), n('d', 'decision', 0, 160), n('y', 'step', 0, 360), n('o', 'step', 400, 360), n('s', 'step', 0, 560)],
    [e('1', 'a', 'd'), e('2', 'd', 'y', 'yes'), e('3', 'd', 'o', 'no'), e('4', 'y', 's'), e('5', 'o', 's'), e('6', 's', 'a')]), labels, measure);
  assert.equal(scene.edges.length, 6);
  for (const ed of scene.edges) {
    assert.ok(ed.pts.length >= 2, ed.id);
    for (let i = 1; i < ed.pts.length; i++) {
      const [p, q] = [ed.pts[i - 1], ed.pts[i]];
      assert.ok(p[0] === q[0] || p[1] === q[1], `edge ${ed.id} segment ${i} is not horizontal or vertical`);
    }
    assert.deepEqual([ed.x1, ed.y1], ed.pts[0]);
  }
  const byId = Object.fromEntries(scene.edges.map(x => [x.id, x]));
  const dec = scene.nodes[1];
  // Yes leaves the bottom point, No leaves the right point of the diamond.
  assert.deepEqual(byId['2'].pts[0], [0, 160 + dec.h / 2]);
  assert.deepEqual(byId['3'].pts[0], [dec.w / 2, 160]);
  assert.deepEqual(byId['3'].pts.at(-1), [400, 360 - scene.nodes[3].h / 2]);
  // The label sits next to the start of its arrow, not on top of the box.
  assert.ok(byId['3'].lx > dec.w / 2 && byId['3'].ly < 160);
  // The edges are in the scene bounds.
  const b = scene.bounds;
  for (const ed of scene.edges) for (const [x, y] of ed.pts) assert.ok(x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
});

test('F29 side by side boxes connect with the facing sides; overlapping boxes get no arrow', () => {
  const scene = buildScene(flow([n('a', 'step', 0, 0), n('b', 'step', 400, 30), n('c', 'step', -400, 0), n('x', 'step', 10, 10)],
    [e('1', 'a', 'b'), e('2', 'a', 'c'), e('3', 'a', 'x')]), labels, measure);
  const byId = Object.fromEntries(scene.edges.map(x => [x.id, x]));
  assert.deepEqual(byId['1'].pts[0], [110, 0]);
  assert.deepEqual(byId['1'].pts.at(-1), [290, 30]);
  assert.deepEqual(byId['2'].pts[0], [-110, 0]);
  assert.equal(byId['3'], undefined);
});

test('F29 edgePath rounds corners and keeps the end points', () => {
  assert.equal(edgePath([[0, 0], [0, 100]]), 'M0 0L0 100');
  const d = edgePath([[0, 0], [0, 50], [100, 50], [100, 100]]);
  assert.ok(d.startsWith('M0 0L0 40Q0 50 10 50'), d);
  assert.ok(d.endsWith('L100 100'), d);
  assert.equal(edgePath([]), '');
});

test('F29 a decision whose Yes and No both loop back leaves by different sides', () => {
  const scene = buildScene(flow([n('a', 'step', 0, 0), n('d', 'decision', 0, 300), n('b', 'step', 400, 0)], [e('1', 'a', 'd'), e('2', 'd', 'a', 'yes'), e('3', 'd', 'b', 'no')]), labels, measure);
  const byId = Object.fromEntries(scene.edges.map(x => [x.id, x]));
  const dec = scene.nodes[1];
  assert.equal(byId['2'].pts[0][0], -dec.w / 2, 'yes leaves the left point');
  assert.equal(byId['3'].pts[0][0], dec.w / 2, 'no leaves the right point');
  assert.ok(byId['2'].pts.some(([x]) => x < -dec.w / 2), 'yes runs outside the left of the diamond');
});

const box = (cx, cy, w = 220, h = 60) => ({ cx, cy, w, h });
const hits = (pts, b) => pts.slice(1).some((q, i) => {
  const p = pts[i];
  return Math.max(p[0], q[0]) > b.cx - b.w / 2 && Math.min(p[0], q[0]) < b.cx + b.w / 2
    && Math.max(p[1], q[1]) > b.cy - b.h / 2 && Math.min(p[1], q[1]) < b.cy + b.h / 2;
});

test('F30 an arrow goes round a box that sits in its way and stays axis aligned', () => {
  const a = box(0, 0), b = box(0, 400), wall = box(0, 200, 220, 60);
  const plain = routeEdge(a, b, '', false);
  assert.ok(hits(plain, wall));
  const pts = routeEdge(a, b, '', false, [wall]);
  assert.ok(!hits(pts, wall), JSON.stringify(pts));
  assert.deepEqual(pts[0], [0, 30]);
  assert.deepEqual(pts[pts.length - 1], [0, 370]);
  assert.ok(pts.slice(1).every((q, i) => q[0] === pts[i][0] || q[1] === pts[i][1]));
  // first run leaves downward, last run enters downward
  assert.ok(pts[1][1] > 30 && pts[1][0] === 0);
  assert.ok(pts[pts.length - 2][0] === 0 && pts[pts.length - 2][1] < 370);
});

test('F30 a free route is left alone, and several boxes in a column are all avoided', () => {
  const a = box(0, 0), b = box(0, 400);
  assert.deepEqual(routeEdge(a, b, '', false, [box(500, 200)]), routeEdge(a, b, '', false));
  const wall = [box(0, 120), box(0, 200), box(0, 280)];
  const pts = routeEdge(a, b, '', false, wall);
  assert.ok(wall.every(w => !hits(pts, w)));
});

test('F30 bend moves the adjustable run and switches detours off', () => {
  const a = box(0, 0), b = box(100, 400);
  const r = routeEdgeFull(a, b, '', false, [], 250);
  assert.equal(r.axis, 'y');
  assert.deepEqual(r.pts, [[0, 30], [0, 250], [100, 250], [100, 370]]);
  assert.deepEqual(r.at, [50, 250]);
  const wall = box(50, 250, 300, 40);
  assert.deepEqual(routeEdgeFull(a, b, '', false, [wall], 250).pts, r.pts); // user's choice is kept
  const loop = routeEdgeFull(box(0, 400), box(0, 0), '', false, [], 300);
  assert.equal(loop.axis, 'x');
  assert.equal(loop.pts[1][0], 300);
});

test('F30 buildScene avoids other boxes and reports the bend handle', () => {
  const f = flow([n('a', 'step', 0, 0), n('m', 'step', 0, 200), n('b', 'step', 0, 400)], [e('e1', 'a', 'b')]);
  const sc = buildScene(f, labels, measure);
  const edge = sc.edges[0];
  const mid = sc.nodes[1];
  assert.ok(!hits(edge.pts, mid));
  const f2 = flow([n('a', 'step', 0, 0), n('b', 'step', 100, 400)], [{ ...e('e1', 'a', 'b'), bend: 150 }]);
  const e2 = buildScene(f2, labels, measure).edges[0];
  assert.equal(e2.bendAxis, 'y');
  assert.equal(e2.bendAt[1], 150);
  assert.equal(buildScene(f, labels, measure).edges[0].bendAxis, null);
});

test('F30 a straight arrow has no bend handle', () => {
  assert.equal(routeEdgeFull(box(0, 0), box(0, 300), '', false).axis, null);
  assert.equal(routeEdgeFull(box(0, 0), box(400, 0), '', false).axis, null);
});

test('F41 start node is laid out and labelled', () => {
  const l2 = { ...labels, start: 'Đầu vào' };
  const sc = buildScene(flow([n('s', 'start', 0, 0, { title: 'Hạt' }), n('r', 'product', 400, 200)], [e('1', 's', 'r')]), l2, measure);
  assert.ok(sc.nodes[0].aria.includes('Đầu vào'));
});

test('a larger text size makes the box taller and widens the text, not the box', () => {
  const long = 'một tên bước khá dài để phải xuống dòng nhiều lần trong ô';
  const small = buildScene(flow([n('a', 'step', 0, 0, { title: long })]), labels, measure).nodes[0];
  const big = buildScene(flow([n('a', 'step', 0, 0, { title: long, fs: 22 })]), labels, measure).nodes[0];
  assert.equal(small.fs, 11.2);
  assert.equal(big.fs, 22);
  assert.equal(big.w, small.w);
  assert.ok(big.h > small.h);
  assert.ok(big.lh > small.lh);
  const wild = buildScene(flow([n('a', 'step', 0, 0, { fs: 500 })]), labels, measure).nodes[0];
  assert.equal(wild.fs, 11.2);
});

test('nearly aligned boxes get one straight arrow; far apart ones still jog', () => {
  const a = { cx: 392, cy: 100, w: 373, h: 80 };
  const near = routeEdge(a, { cx: 368, cy: 280, w: 373, h: 80 }, '', false);
  assert.equal(near.length, 2);
  assert.equal(near[0][0], near[1][0]);
  const far = routeEdge(a, { cx: 560, cy: 280, w: 373, h: 80 }, '', false);
  assert.ok(far.length > 2);
});
