/* Density audit: rules for a tidy, simple Experiments table (Memory UI Checks M14).
 * tests/ui-density.mjs runs it on a fixed project at two widths. To run it by hand, open a project's
 * Experiments tab, move the mouse off the table, paste the file in the console and call the function.
 * It reads the screen as a user sees it at rest: no hover, no focus, no open popup.
 * Returns { findings, counts, seen }. seen tells the runner what the rules could read (rows, columns, fields),
 * so a renamed class that hides the table fails the run instead of passing it.
 *   D1 empty-column   a column whose cells hold no data and no field in any sample row (only buttons or nothing)
 *   D2 fake-value     an empty field that shows a value: a placeholder such as 0 or —, or a visible unit beside it
 *   D3 counts         visible buttons per region; the runner compares them with tests/density-budget.json
 *   D4 repeat-label   a cell that repeats its own column header as a heading
 * Each finding has rule, where and text. Keep it free of app imports so it runs anywhere. */
() => {
  const findings = [];
  const add = (rule, where, text) => findings.push({ rule, where, text });
  const view = document.getElementById('view') || document.body;
  const hidden = (e) => {
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return true;
    }
    const r = e.getBoundingClientRect();
    return r.width === 0 || r.height === 0;
  };
  const label = (e) => (e.getAttribute('aria-label') || e.title || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const ownText = (cell) => {
    const c = cell.cloneNode(true);
    c.querySelectorAll('svg, [aria-hidden="true"], .sr-only, .vh').forEach((n) => n.remove()); // text on a button is data the user reads; an icon is not
    return c.textContent.replace(/\s+/g, ' ').trim();
  };
  const FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable="true"], img';

  const seen = { rows: 0, columns: 0, fields: 0 };
  const table = view.querySelector('table.lab');
  if (table) {
    const heads = [...table.querySelectorAll('thead th')];
    const rows = [...table.querySelectorAll('tbody tr[data-sid]')].filter((r) => r.cells.length === heads.length);
    seen.rows = rows.length;
    heads.forEach((th, i) => {
      if (hidden(th)) return;
      seen.columns++;
      const name = th.textContent.trim() || `cột ${i + 1}`;
      const cells = rows.map((r) => r.cells[i]).filter((c) => c && !hidden(c));
      if (!cells.length) return;
      // D1: one data slot is enough to keep a column; a column of buttons only belongs in another cell (M2).
      if (!cells.some((c) => ownText(c) || c.querySelector(FIELD))) add('D1', name, 'Cột không có dữ liệu hay ô nhập ở hàng nào');
      // D4: the header already names the cell; a heading inside repeats it.
      const key = th.textContent.trim().toLowerCase();
      if (key) for (const c of cells) {
        const dup = [...c.querySelectorAll('*')].find((n) => !n.children.length && !hidden(n) && n.textContent.trim().toLowerCase() === key);
        if (dup) { add('D4', name, `Ô lặp lại tiêu đề cột: "${dup.textContent.trim()}"`); break; }
      }
    });
  }

  // D2: an empty field must look empty. Count each pattern once per region, so one finding means one fix.
  const once = new Set();
  for (const f of view.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea')) {
    if (hidden(f)) continue;
    seen.fields++;
    if (f.value !== '') continue;
    const where = f.closest('td')?.dataset.col || f.closest('[class]')?.className.split(' ')[0] || f.tagName.toLowerCase();
    const ph = (f.getAttribute('placeholder') || '').trim();
    if (/^[-—–]?\s*\d*(?:[.,]\d+)?$/.test(ph) && /[\d—–-]/.test(ph) && !once.has('p' + where + ph)) {
      once.add('p' + where + ph);
      add('D2', where, `Ô trống hiện chữ mờ "${ph}" trông như đã có số liệu`);
    }
    const next = f.nextElementSibling;
    if (next && (next.tagName === 'SELECT' || /unit|cmu/.test(next.className)) && !hidden(next) && !once.has('u' + where)) {
      once.add('u' + where);
      add('D2', where, `Ô trống vẫn hiện đơn vị "${label(next.tagName === 'SELECT' ? next.selectedOptions[0] || next : next)}"`);
    }
  }

  // D3: buttons the user sees at rest, per region. The budget file turns any increase into a failure.
  const visibleButtons = (root) => (root ? [...root.querySelectorAll('button, a.btn, [role=button]')].filter((b) => !hidden(b)) : []);
  const most = (sel) => Math.max(0, ...[...view.querySelectorAll(sel)].map((r) => visibleButtons(r).length));
  const counts = {
    toolbar: visibleButtons(view.querySelector('.wtool')).length,
    groupRow: most('table.lab tr.grp'),
    sampleRow: most('table.lab tr[data-sid]'),
    addRow: most('table.lab tr.addrow'),
    screen: visibleButtons(view).length
  };
  return { findings, counts, seen };
}
