/* Click smoke test: one safe click per action group of events-click.ts.
 * Run it like layout-audit.js: open the app signed in (http://127.0.0.1:5191/app.html).
 * The page CSP blocks eval, so load it as a script: copy the file to dist/, then in the console run
 *   const s=document.createElement('script');s.src='/click-smoke.js';document.head.append(s);
 *   await new Promise(r=>s.onload=r); await window.__smoke
 * (or paste the file in the console). The result is also on window.__smoke.
 * It creates one throwaway project, clicks real buttons where the screen has them
 * (a synthetic <button data-act> where it has none), checks the visible result,
 * and deletes the project at the end. Downloads are stubbed, nothing is saved to disk.
 * Returns { passed, failed, rows }. Every row has group, action, ok and detail.
 * Behavior-preserving refactors of events-click.ts must keep failed at 0. */
window.__smoke = (async () => {
  const rows = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const record = (group, action, ok, detail = '') => rows.push({ group, action, ok: !!ok, detail });
  const check = (group, action, got, want) => record(group, action, got === want, `got ${got}, want ${want}`);
  const samples = () => $$('table.lab tr[data-sid]').length;
  const chems = () => $$('[data-act="delChem"]').length;
  const projectId = () => (location.hash.match(/#\/project\/([^/]+)/) || [])[1] || '';
  const cnt = (tab) => { const el = document.querySelector(`a.ptab[href$="/${tab}"] .cnt`); return el ? Number(el.textContent) : NaN; };
  const dialogOpen = () => document.getElementById('scrim')?.classList.contains('on');
  const confirmText = () => (document.body.innerText.includes('Khôi phục để chỉnh sửa') ? 'asked' : 'silent');
  /* Click the first real element for an action; else add a synthetic button inside #view. */
  async function act(action, data = {}, scope = document) {
    const sel = `[data-act="${action}"]` + Object.entries(data).map(([k, v]) => `[data-${k}="${v}"]`).join('');
    let el = scope.querySelector(sel);
    let synthetic = false;
    if (!el) {
      el = document.createElement('button');
      el.dataset.act = action;
      Object.entries(data).forEach(([k, v]) => { el.dataset[k] = v; });
      (document.getElementById('view') || document.body).appendChild(el);
      synthetic = true;
    }
    el.click();
    await wait(250);
    if (synthetic) el.remove();
    return synthetic ? 'synthetic' : 'real';
  }
  const go = async (hash) => { location.hash = hash; await wait(450); };
  const menuItem = (text) => $$('.ctxmenu .ctx-item').find((b) => b.textContent.trim().startsWith(text));
  const closeMenu = async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100); };

  /* stub downloads */
  const downloads = [];
  const realAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) { downloads.push(this.download); return; } return realAnchorClick.call(this); };

  let pid = '';
  try {
    /* tree */
    await go('#/menu');
    const before = $$('.tn').length;
    await act('addRoot');
    await wait(300);
    pid = projectId();
    record('tree', 'addRoot', !!pid && $$('.tn').length === before + 1, `project ${pid}, nodes ${before} -> ${$$('.tn').length}`);
    if (!pid) throw new Error('no project created, cannot continue');

    /* sample */
    await go(`#/project/${pid}/work`);
    const s0 = samples();
    await act('addSample');
    check('sample', 'addSample', samples(), s0 + 1);
    const c0 = chems();
    await act('addChem');
    check('sample', 'addChem', chems(), c0 + 1);
    await act('delChem');
    check('sample', 'delChem', chems(), c0);
    const sd = document.querySelector('[data-act="stepDone"]');
    await act('stepDone');
    check('sample', 'stepDone on', document.querySelector('[data-act="stepDone"]')?.getAttribute('aria-pressed'), 'true');
    await act('stepDone');
    check('sample', 'stepDone off', document.querySelector('[data-act="stepDone"]')?.getAttribute('aria-pressed'), 'false');
    record('sample', 'stepDone has button', !!sd, '');
    await act('sampleMenu');
    record('sample', 'sampleMenu', $$('.ctxmenu').length === 1, `menus ${$$('.ctxmenu').length}`);
    const copy = menuItem('Sao chép mẫu');
    if (copy) { copy.click(); await wait(250); }
    record('sample', 'copySample', !!copy && document.body.classList.contains('has-clip'), copy ? 'has-clip ' + document.body.classList.contains('has-clip') : 'menu item missing');
    await closeMenu();
    const s1 = samples();
    await act('pasteSample');
    check('sample', 'pasteSample', samples(), s1 + 1);
    await act('sampleMenu');
    const del = menuItem('Xóa');
    if (del) { del.click(); await wait(300); }
    record('sample', 'delSample via menu', !!del && samples() === s1, del ? `rows ${samples()}, want ${s1}` : 'menu item missing');
    await closeMenu();

    /* process */
    await go(`#/project/${pid}/process`);
    const p0 = cnt('process');
    await act('procClone');
    check('process', 'procClone', cnt('process'), p0 + 1);
    await act('procDel', { proc: document.querySelector('[data-act="procDel"]')?.dataset.proc || '' });
    check('process', 'procDel', cnt('process'), p0);

    /* output */
    await go(`#/project/${pid}/output`);
    const how = await act('outMode', { k: 'all' });
    record('output', 'outMode', !!document.querySelector('#view') && !document.body.innerText.includes('Uncaught'), how);

    /* overview */
    await go(`#/project/${pid}/overview`);
    await act('ovMenu');
    record('overview', 'ovMenu', $$('.ctxmenu').length === 1, `menus ${$$('.ctxmenu').length}`);
    await closeMenu();

    /* app: dialogs */
    await act('settings');
    record('app', 'settings opens a dialog', dialogOpen(), '');
    await act('close');
    record('app', 'close', !dialogOpen(), '');
    await act('help');
    record('app', 'help opens a dialog', dialogOpen(), '');
    await act('close');

    /* export */
    await act('exportJson');
    record('export', 'exportJson downloads a file', downloads.length === 1 && /\.json$/.test(downloads[0]), downloads.join(','));

    /* archive and guard */
    await go(`#/project/${pid}/overview`);
    await act('archive');
    record('tree', 'archive', location.hash === '#/archive', location.hash);
    await go(`#/project/${pid}/work`);
    const s2 = samples();
    await act('addSample');
    record('tree', 'archive guard asks before an edit', confirmText() === 'asked' && samples() === s2, `${confirmText()}, rows ${samples()}`);
    const keep = $$('button').find((b) => b.textContent.trim() === 'Giữ nguyên');
    if (keep) { keep.click(); await wait(250); }
    record('tree', 'archive guard keep', !!keep && samples() === s2, `rows ${samples()}`);
    await act('unarchive', { pid });
    record('tree', 'unarchive', !!document.querySelector('[data-act="archive"]'), location.hash);

    /* calc and chart */
    await go('#/calc');
    await act('phMode', { k: 'strong' });
    record('calc', 'phMode renders', !!document.getElementById('view')?.children.length, '');
    await go('#/chart');
    const chartBtn = document.querySelector('[data-act="newChart"]');
    if (chartBtn) {
      await act('newChart', { k: chartBtn.dataset.k });
      record('chart', 'newChart', /#\/chart\/[^/]+/.test(location.hash), location.hash);
      await act('delChart');
      await act('confirmDel' + 'Chart');
      record('chart', 'delChart + confirmDelChart (cleanup)', location.hash === '#/chart', location.hash);
    } else record('chart', 'newChart', false, 'no newChart button on #/chart');
  } catch (err) {
    record('harness', 'exception', false, String(err && err.message || err));
  } finally {
    HTMLAnchorElement.prototype.click = realAnchorClick;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (pid) {
      await go('#/menu');
      await act('delProject', { pid });
      await act('confirmDel', { pid });
      await wait(200);
      record('tree', 'delProject + confirmDel (cleanup)', !document.querySelector(`.tn[data-pid="${pid}"]`), `node present: ${!!document.querySelector(`.tn[data-pid="${pid}"]`)}`);
    }
  }
  const failed = rows.filter((r) => !r.ok);
  return { passed: rows.length - failed.length, failed: failed.length, failures: failed, rows };
})();
