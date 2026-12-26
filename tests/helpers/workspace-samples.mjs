// Documents that exercise every shape the split must carry over (specs/project-rows/ACCEPTANCE.md, K1 to K3).
export const FULL = {
  user: { name: 'Nguyễn Thị Ánh' }, open: { a: true, a1: false }, log: [{ t: 1, text: 'Đã lưu “A”' }], weekly: {}, calc: { v: 0.1 }, lastP: 'a1',
  laterField: { kept: [1, null, 'x'] },
  projects: [
    { id: 'b', name: 'Đứng trước a', children: [] },
    {
      id: 'a', name: 'Cao chiết nghệ "50%" \\ \n 🧪', target: 12.345, tiny: 1e-7, zero: 0, none: null, empty: {}, status: 'active',
      samples: [{ id: 's1', steps: [{ id: 't1', done: true }], results: { tpc: 0.30000000000000004, unit: 'mg/g' } }],
      processes: [{ id: 'q1', steps: [{ name: 'Chiết', children: ['not a project'] }] }],
      trash: { samples: [{ id: 's0', at: 1700000000000 }] },
      flowcharts: [{ id: 'f1', nodes: [{ x: -1.5, y: 2 }], edges: [] }],
      children: [
        { id: 'a2', name: 'Con đứng trước', children: [] },
        { id: 'a1', name: 'Con', children: [{ id: 'a1x', name: 'Cháu', samples: [], children: [] }] },
      ],
    },
    { id: 'c', name: 'Không có children' },
  ],
  charts: [
    { id: 'k2', name: 'Trước', project: 'a1', set: { min: 0.5 }, data: [[1, 2.5]] },
    { id: 'k1', name: 'Chưa gắn', project: null },
    { id: 'k3', name: 'Dự án đã xóa', project: 'gone' },
  ],
};
/** The one accepted difference: a list that was absent comes back empty. */
export function withLists(document) {
  const fill = (list) => (list ?? []).map((p) => ({ ...p, children: fill(p.children) }));
  return { ...document, projects: fill(document.projects), charts: document.charts ?? [] };
}
