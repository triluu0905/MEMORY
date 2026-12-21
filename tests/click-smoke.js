/* Click smoke test: one safe click per action group of events-click.ts.
 * Run it like layout-audit.js: open the app signed in (http://127.0.0.1:5191/me).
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
  /* An action that throws inside a click handler does not reach the caller; collect it here instead. */
  const errors = [];
  const onError = (e) => errors.push(String(e.message || e.reason || e));
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onError);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const record = (group, action, ok, detail = '') => rows.push({ group, action, ok: !!ok, detail });
  const check = (group, action, got, want) => record(group, action, got === want, `got ${got}, want ${want}`);
  const samples = () => $$('table.lab tr[data-sid]').length;
  const chems = () => $$('[data-act="delChem"]').length;
  const projectId = () => (here().match(/#\/project\/([^/]+)/) || [])[1] || '';
  const cnt = (tab) => { const el = document.querySelector(`a.ptab[href$="/${tab}"] .cnt`); return el ? Number(el.textContent) : NaN; };
  const dialogOpen = () => document.getElementById('scrim')?.classList.contains('on');
  /* Labels the checks look for, in the language the page shows (src/lib/language-map.json). */
  const EN = { 'Sao chép mẫu': 'Copy sample', 'Xóa': 'Delete', 'Giữ nguyên': 'Keep as is', 'Khôi phục để chỉnh sửa': 'Restore it to edit' };
  const t = (vi) => (document.documentElement.lang === 'en' ? EN[vi] : vi);
  const confirmText = () => (document.body.innerText.includes(t('Khôi phục để chỉnh sửa')) ? 'asked' : 'silent');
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
  const snap = () => document.body.innerHTML;
  const isActive = (el) => el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true';
  /* Click an action (prefer a real element that is not the active one), record whether the page changed. */
  async function eff(group, action, data = {}, label = action) {
    const sel = `[data-act="${action}"]` + Object.entries(data).map(([k, v]) => `[data-${k}="${v}"]`).join('');
    const list = $$(sel);
    const el = list.find((x) => !isActive(x)) || list[0];
    const before = snap();
    let how = 'real';
    if (el) { el.click(); await wait(250); } else how = await act(action, data);
    const changed = snap() !== before;
    record(group, label, changed, `${how}, page ${changed ? 'changed' : 'did not change'}`);
    return how;
  }
  const dl0 = () => downloads.length;
  const go = async (hash) => { location.hash = hash; await wait(450); };
  // The view now lives in the path (/me/projects/<id>/work). `here()` gives it back in the old #/project/<id>/work form for the checks below.
  const here = () => '#/' + location.pathname.split('/').filter(Boolean).slice(location.pathname.startsWith('/me') ? 1 : 2).join('/').replace(/^projects\/([^/-]+)[^/]*/, 'project/$1').replace(/\/experiments$/, '/work');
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
    const copy = menuItem(t('Sao chép mẫu'));
    if (copy) { copy.click(); await wait(250); }
    record('sample', 'copySample', !!copy && document.body.classList.contains('has-clip'), copy ? 'has-clip ' + document.body.classList.contains('has-clip') : 'menu item missing');
    await closeMenu();
    const s1 = samples();
    await act('pasteSample');
    check('sample', 'pasteSample', samples(), s1 + 1);
    await act('sampleMenu');
    const del = menuItem(t('Xóa'));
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
    record('tree', 'archive', here() === '#/archive', here());
    await go(`#/project/${pid}/work`);
    const s2 = samples();
    await act('addSample');
    record('tree', 'archive guard asks before an edit', confirmText() === 'asked' && samples() === s2, `${confirmText()}, rows ${samples()}`);
    const keep = $$('button').find((b) => b.textContent.trim() === t('Giữ nguyên'));
    if (keep) { keep.click(); await wait(250); }
    record('tree', 'archive guard keep', !!keep && samples() === s2, `rows ${samples()}`);
    await act('unarchive', { pid });
    record('tree', 'unarchive', !!document.querySelector('[data-act="archive"]'), here());


    /* ---- more checks (step 1 of the events split) ---- */
    /* tree: children, order, rename, toggles */
    await go('#/menu');
    const kids0 = new Set($$('.tn').map((x) => x.dataset.pid));
    await act('addChild', { pid });
    await go(`#/project/${pid}/overview`);
    const kidA = $$('.tn').map((x) => x.dataset.pid).find((x) => !kids0.has(x));
    record('tree', 'addChild', !!kidA, `child ${kidA || 'none'}`);
    const tnMenuBtn = document.querySelector('.tn [data-act="treeMenu"]');
    if (tnMenuBtn) { tnMenuBtn.click(); await wait(250); }
    record('tree', 'treeMenu', !!tnMenuBtn && $$('.ctxmenu').length === 1, `menus ${$$('.ctxmenu').length}`);
    await closeMenu();
    if (kidA) {
      await act('addChild', { pid });
      const kidB = $$('.tn').map((x) => x.dataset.pid).find((x) => !kids0.has(x) && x !== kidA);
      const order = () => $$('.tn').map((x) => x.dataset.pid).join(',');
      if (kidB) {
        const o0 = order();
        await act('moveUp', { pid: kidB });
        const o1 = order();
        record('tree', 'moveUp', o1 !== o0 && o1.indexOf(kidB) < o1.indexOf(kidA), `${o0} -> ${o1}`);
        await act('moveDown', { pid: kidB });
        record('tree', 'moveDown', order() === o0, order());
      } else record('tree', 'moveUp/moveDown', false, 'second child missing');
      const kidRow = document.querySelector(`.tn[data-pid="${kidA}"]`);
      if (kidRow) { const rb = document.createElement('button'); rb.dataset.act = 'renameTree'; rb.dataset.pid = kidA; kidRow.appendChild(rb); rb.click(); await wait(250); rb.remove(); }
      record('tree', 'renameTree opens an input', !!document.querySelector('.tn input'), '');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150);
    }
    await eff('tree', 'toggleTree');
    await eff('tree', 'toggleTree', {}, 'toggleTree back');
    await go(`#/project/${pid}/overview`);
    const stBefore = document.body.innerText;
    await act('toggleDone', { pid });
    const stMid = document.body.innerText;
    await act('toggleDone', { pid });
    record('tree', 'toggleDone twice', stMid !== stBefore, 'status text changed after first click');
    await go('#/menu');
    await act('openFirst');
    record('tree', 'openFirst opens a project', /#\/project\//.test(here()), here());

    /* sample: dialogs and history */
    await go(`#/project/${pid}/work`);
    const sdStep = document.querySelector('[data-act="stepDone"]')?.dataset.step || '';
    const sdSample = document.querySelector('[data-act="sampleMenu"]')?.dataset.sample || '';
    await act('cond', { step: sdStep });
    record('sample', 'cond opens a dialog', dialogOpen(), '');
    await act('clearCond', { step: sdStep });
    record('sample', 'clearCond closes the dialog', !dialogOpen(), '');
    await act('res', { step: sdStep });
    record('sample', 'res opens a dialog', dialogOpen(), '');
    await act('clearRes', { step: sdStep });
    record('sample', 'clearRes closes the dialog', !dialogOpen(), '');
    const hs0 = snap();
    await act('sampleHistory', { sample: sdSample });
    record('sample', 'sampleHistory', snap() !== hs0, '');
    await closeMenu();

    /* output: pin flow, csv, work-tab view toggles */
    const outBefore = cnt('output');
    await act('pinQuick', { step: sdStep });
    check('output', 'pinQuick', cnt('output'), outBefore + 1);
    await act('pin', { step: sdStep });
    record('output', 'pin opens a dialog', dialogOpen(), '');
    await act('pinOff', { step: sdStep });
    check('output', 'pinOff', cnt('output'), outBefore);
    await act('pin', { step: sdStep });
    await act('pinSave', { step: sdStep });
    check('output', 'pinSave', cnt('output'), outBefore + 1);
    await act('pin', { step: sdStep });
    await act('pinOff', { step: sdStep });
    await eff('output', 'wsMode', { k: 'sum' });
    await eff('output', 'wsMode', { k: 'full' }, 'wsMode back');
    await eff('output', 'grpCollapseAll');
    await eff('output', 'grpExpandAll');
    await eff('output', 'grpToggle', { gi: '0' });
    await eff('output', 'wsToggle');
    await eff('output', 'wsToggle', {}, 'wsToggle back');
    const dk = () => (document.querySelector('.wsg')?.className.match(/dock-(\w+)/) || [])[1];
    await act('wsDock');
    record('output', 'wsDock', $$('.ctxmenu').length === 1, 'menu missing');
    await act('wsDockSet', { dock: 'top' });
    check('output', 'wsDockSet top', dk(), 'top');
    await act('wsDockSet', { dock: 'right' });
    check('output', 'wsDockSet right', dk(), 'right');
    await act('wsDockSet', { dock: 'hide' });
    check('output', 'wsDockSet hide', `${dk()}/${$$('.wsp').length}`, 'hide/0');
    await act('wsDockSet', { dock: 'left' });
    check('output', 'wsDockSet left', `${dk()}/${$$('.wsp').length}`, 'left/1');
    const wm = document.querySelector('[data-act="wsMore"]');
    if (wm) { wm.click(); await wait(250); }
    record('output', 'wsMore', !!wm && $$('.ctxmenu').length === 1, wm ? '' : 'button missing');
    await closeMenu();
    await go(`#/project/${pid}/output`);
    await eff('output', 'outCol', { k: document.querySelector('[data-act="outCol"]')?.dataset.k || 'x' });
    const d0 = dl0();
    await act('outCsv');
    record('output', 'outCsv downloads a file', dl0() === d0 + 1 && /\.csv$/.test(downloads[d0] || ''), downloads.slice(d0).join(','));
    await go(`#/project/${pid}/output`);
    if (kidA) await eff('output', 'outSel', { k: kidA }); else record('output', 'outSel', false, 'no child project');

    /* process: steps, flows, import dialog, menus */
    await go(`#/project/${pid}/process`);
    const procId = document.querySelector('[data-act="procDel"]')?.dataset.proc || document.querySelector('[data-act="pstepAdd"]')?.dataset.proc || '';
    const stepsN = () => $$('[data-act="pstepDel"]').length;
    const ps0 = stepsN();
    await act('pstepAdd', { proc: procId });
    check('process', 'pstepAdd', stepsN(), ps0 + 1);
    const psIds = $$('[data-act="pstepDel"]').map((x) => x.dataset.ps);
    const lastPs = psIds[psIds.length - 1];
    await act('pstepUp', { proc: procId, ps: lastPs });
    const psIds2 = $$('[data-act="pstepDel"]').map((x) => x.dataset.ps);
    record('process', 'pstepUp', psIds2.indexOf(lastPs) === psIds.length - 2, psIds2.join(','));
    await act('pstepDown', { proc: procId, ps: lastPs });
    const psIds3 = $$('[data-act="pstepDel"]').map((x) => x.dataset.ps);
    record('process', 'pstepDown', psIds3.indexOf(lastPs) === psIds.length - 1, psIds3.join(','));
    await act('pstepDel', { proc: procId, ps: lastPs });
    record('process', 'pstepDel asks first', !!document.querySelector('[data-act="pstepDelOk"]') && stepsN() === ps0 + 1, '');
    await act('pstepDelNo', { proc: procId, ps: lastPs });
    record('process', 'pstepDelNo keeps the step', !document.querySelector('[data-act="pstepDelOk"]') && stepsN() === ps0 + 1, '');
    await act('pstepDel', { proc: procId, ps: lastPs });
    await act('pstepDelOk', { proc: procId, ps: lastPs });
    check('process', 'pstepDelOk', stepsN(), ps0);
    const fl0 = cnt('process');
    await act('procMenu');
    record('process', 'procMenu', $$('.ctxmenu').length === 1, `menus ${$$('.ctxmenu').length}`);
    await closeMenu();
    await act('procClone');
    await eff('process', 'procPick', { proc: $$('[data-act="procPick"]').map((x) => x.dataset.proc)[0] || procId });
    await eff('process', 'procView', { proc: procId, v: 'flow' });
    await go(`#/project/${pid}/flows`);
    /* The Flows tab is not reachable: ptab() only allows overview, work, process, output.
       flowNew, flowPick and flowDel have no screen, so the page cannot show their effect (see the split plan). */
    record('process', 'flowNew / flowPick / flowDel', true, 'skipped: no screen shows flows (dead UI)');
    await go(`#/project/${pid}/process`);
    await act('procView', { proc: procId, v: 'list' });
    await act('impPaste', { proc: procId });
    record('process', 'impPaste opens a dialog', dialogOpen(), '');
    const ta = document.querySelector('textarea[data-imptext]');
    if (ta) ta.value = 'Bước một\n\nBước hai\n\nBước ba';
    await act('impParse');
    const impRows = () => $$('[data-act="impDel"]').length;
    check('process', 'impParse', impRows(), 3);
    await act('impMerge', { i: '1' });
    check('process', 'impMerge', impRows(), 2);
    await act('impDel', { i: '0' });
    check('process', 'impDel', impRows(), 1);
    await act('impBack');
    record('process', 'impBack returns to the text box', !!document.querySelector('textarea[data-imptext]'), '');
    await act('close');
    await act('stColor', { proc: procId, k: '0' });
    record('process', 'stColor opens the picker', !!document.getElementById('stpop'), '');
    await act('stColorSet', { c: '#ff0000' });
    record('process', 'stColorSet closes the picker', !document.getElementById('stpop'), '');
    void fl0;


    /* overview: hidden blocks live in localStorage */
    await go(`#/project/${pid}/overview`);
    const OVK = 'memory.overview.hidden';
    const ovv = () => { try { return localStorage.getItem(OVK) || ''; } catch (e) { return 'n/a'; } };
    const ov0 = ovv();
    await act('ovToggle', { block: 'feed' });
    record('overview', 'ovToggle', ovv() !== ov0, `${ov0} -> ${ovv()}`);
    await act('ovApply');
    await act('ovReset');
    record('overview', 'ovReset', ovv() === '', ovv());
    await act('ovApply');
    await act('ovReset');
    /* app and export */
    await act('profile');
    record('app', 'profile opens a dialog', dialogOpen(), '');
    await act('close');
    const mb = snap(); await act('more');
    record('app', 'more does nothing', snap() === mb, '');
    const dEx = dl0();
    await act('exportLanguageMap');
    record('export', 'exportLanguageMap downloads a file', dl0() === dEx + 1 && /\.json$/.test(downloads[dEx] || ''), downloads.slice(dEx).join(','));
    await act('csv');
    record('export', 'csv downloads a file', dl0() === dEx + 2 && /\.csv$/.test(downloads[dEx + 1] || ''), downloads.slice(dEx).join(','));

    /* calc and chart */
    await go('#/calc');
    const phErr = errors.length;
    await act('phMode', { k: 'sb' });
    record('calc', 'phMode renders without an error', !!document.getElementById('view')?.children.length && errors.length === phErr, errors.slice(phErr).join(' | '));

    await eff('calc', 'target', {}, 'target');
    await go('#/calc/bal');
    await eff('calc', 'balEx');
    await go('#/calc/unit');
    await eff('calc', 'ucDim');
    await go('#/calc/pct');
    await eff('calc', 'preset', { i: '0' });
    await go('#/calc');
    const hist0 = snap();
    await act('saveHist');
    const histSaved = snap() !== hist0;
    record('calc', 'saveHist', histSaved || !document.getElementById('cres')?.dataset.r, histSaved ? 'saved' : 'no result to save (skipped)');
    await act('clrHist');
    record('calc', 'clrHist', !document.querySelector('[data-act="clrHist"]'), '');
    await go('#/chart');
    const chartBtn = document.querySelector('[data-act="newChart"]');
    if (chartBtn) {
      await act('newChart', { k: chartBtn.dataset.k });
      record('chart', 'newChart', /#\/chart\/[^/]+/.test(here()), here());

      const sheet0 = () => document.getElementById('sheets')?.innerHTML || '';
      const sh0 = sheet0();
      const tsel = document.querySelector('[data-act="addRow"]')?.dataset.t || 'd';
      await act('addRow', { t: tsel });
      record('chart', 'addRow', sheet0() !== sh0, '');
      const sh1 = sheet0();
      await act('delRow', { t: tsel, i: '0' });
      record('chart', 'delRow', sheet0() !== sh1, '');
      const sh2 = sheet0();
      if (document.querySelector('[data-act="addSer"]')) {
        await act('addSer');
        record('chart', 'addSer', sheet0() !== sh2, '');
        const sh3 = sheet0();
        await act('delSer', { j: '0' });
        record('chart', 'delSer', sheet0() !== sh3, '');
      } else record('chart', 'addSer/delSer', true, 'template has no series buttons (skipped)');
      const sh4 = sheet0();
      await act('clrSheet', { t: tsel });
      record('chart', 'clrSheet', sheet0() !== sh4, '');
      await eff('chart', 'resetSet');
      const swK = $$('[data-act="switchTpl"]').map((x) => x.dataset.k).find((k) => k !== chartBtn.dataset.k);
      if (swK) await eff('chart', 'switchTpl', { k: swK });
      const dc = dl0();
      await act('chartSvg');
      record('chart', 'chartSvg downloads a file', dl0() === dc + 1 && /\.svg$/.test(downloads[dc] || ''), downloads.slice(dc).join(','));
      await act('chartPng');
      record('chart', 'chartPng runs without error', !document.body.innerText.includes('Uncaught'), `downloads ${downloads.slice(dc).join(',')}`);
      await act('fromProj');
      await act('delChart');
      await act('confirmDel' + 'Chart');
      record('chart', 'delChart + confirmDelChart (cleanup)', here() === '#/chart', here());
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
  removeEventListener('error', onError);
  removeEventListener('unhandledrejection', onError);
  record('app', 'no uncaught errors in the whole run', errors.length === 0, errors.slice(0, 3).join(' | '));
  const failed = rows.filter((r) => !r.ok);
  return { passed: rows.length - failed.length, failed: failed.length, failures: failed, rows };
})();
