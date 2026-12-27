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
  /* A context menu closes on any scroll or window blur (src/ui/context-menu.ts). Right after a row is added the page may
     still be scrolling it into view, so open the menu once more if that closed it. Returns how many tries it took. */
  async function openMenu(action, data = {}) {
    for (let i = 1; i <= 2; i++) {
      await act(action, data);
      await wait(100);
      if ($$('.ctxmenu').length === 1) return i;
      await wait(400);
    }
    return 0;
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
  const toastOn = () => !!document.getElementById('toast')?.classList.contains('on');
  /* The confirm dialog of src/ui/dialog.ts: cancel is type=button, confirm is type=submit. */
  const askBtn = (type) => document.querySelector(`dialog.md button[type="${type}"]`);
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
    const smTries = await openMenu('sampleMenu');
    record('sample', 'sampleMenu', smTries > 0, `menus ${$$('.ctxmenu').length}, tries ${smTries}`);
    const copy = menuItem(t('Sao chép mẫu'));
    if (copy) { copy.click(); await wait(250); }
    record('sample', 'copySample', !!copy && document.body.classList.contains('has-clip'), copy ? 'has-clip ' + document.body.classList.contains('has-clip') : 'menu item missing');
    await closeMenu();
    const s1 = samples();
    await act('pasteSample');
    check('sample', 'pasteSample', samples(), s1 + 1);
    await openMenu('sampleMenu');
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
    /* saveSettings writes the same name and lab back to the account: it changes nothing. */
    await act('settings');
    const setErr = errors.length;
    await act('saveSettings');
    await wait(800);
    record('app', 'saveSettings closes the dialog', !dialogOpen() && errors.length === setErr, errors.slice(setErr).join(' | '));
    if (dialogOpen()) await act('close');

    /* export */
    await act('exportJson');
    record('export', 'exportJson downloads a file', downloads.length === 1 && /\.json$/.test(downloads[0]), downloads.join(','));

    /* archive and guard */
    await go(`#/project/${pid}/overview`);
    await act('archive');
    record('tree', 'archive', here() === '#/archive', here());
    const ao = document.querySelector(`[data-act="archOpen"][data-pid="${pid}"]`);
    if (ao) { ao.click(); await wait(450); }
    record('tree', 'archOpen opens the archived project', !!ao && here() === `#/project/${pid}/overview`, ao ? here() : 'button missing');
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
    await eff('output', 'wsMode', { k: 'sample' }, 'wsMode sample');
    await eff('output', 'svToggle');
    await eff('output', 'svToggle', {}, 'svToggle back');
    await eff('output', 'wsMode', { k: 'full' }, 'wsMode full again');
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

    /* work tab: tools tray, group done, skip and restore, yield, Excel */
    await go(`#/project/${pid}/work`);
    const wt = document.querySelector('[data-act="wsTools"]');
    if (wt) { wt.click(); await wait(250); }
    record('work', 'wsTools opens the tray', !!wt && !!document.getElementById('wsTray'), wt ? '' : 'button missing');
    const chip = document.querySelector('#wsTray [data-act="wsCol"]');
    const chipCol = chip?.dataset.col || '';
    const chipOn = chip?.getAttribute('aria-pressed');
    if (chip) { chip.click(); await wait(250); }
    const chipAfter = () => document.querySelector(`#wsTray [data-act="wsCol"][data-col="${chipCol}"]`);
    record('work', 'wsCol hides a column', !!chip && chipAfter()?.getAttribute('aria-pressed') !== chipOn, `${chipCol}: ${chipOn} -> ${chipAfter()?.getAttribute('aria-pressed')}`);
    chipAfter()?.click(); await wait(250);
    const dense0 = !!document.querySelector('.dense');
    await act('wsDense', { v: dense0 ? '0' : '1' });
    record('work', 'wsDense switches row height', !!document.querySelector('.dense') !== dense0, `dense ${dense0} -> ${!!document.querySelector('.dense')}`);
    await act('wsDense', { v: dense0 ? '1' : '0' });
    const zoomNow = () => parseInt(document.querySelector('[data-act="wsZoom"][data-d="0"]')?.textContent || '', 10);
    const z0 = zoomNow();
    await act('wsZoom', { d: z0 >= 200 ? '-1' : '1' });
    record('work', 'wsZoom steps by 10%', Math.abs(zoomNow() - z0) === 10, `${z0} -> ${zoomNow()}`);
    await act('wsZoom', { d: '0' });
    record('work', 'wsZoom resets to 100%', zoomNow() === 100, String(zoomNow()));
    for (let i = 0; i < Math.abs(z0 - 100) / 10; i++) await act('wsZoom', { d: z0 > 100 ? '1' : '-1' });
    if (document.getElementById('wsTray')) await act('wsTools');
    const gd = document.querySelector('[data-act="grpDone"]');
    const gdSel = gd ? `[data-act="grpDone"][data-proc="${gd.dataset.proc}"][data-k="${gd.dataset.k}"]` : '';
    const gd0 = gd?.getAttribute('aria-pressed');
    if (gd) { gd.click(); await wait(250); }
    const gd1 = gdSel && document.querySelector(gdSel)?.getAttribute('aria-pressed');
    if (gd) { document.querySelector(gdSel)?.click(); await wait(250); }
    record('work', 'grpDone toggles the step', !!gd && gd1 !== gd0 && document.querySelector(gdSel)?.getAttribute('aria-pressed') === gd0, `${gd0} -> ${gd1} -> ${gdSel && document.querySelector(gdSel)?.getAttribute('aria-pressed')}`);
    /* A sample must keep one step, so add a second process step, bring the sample into it, skip it, then remove the step. */
    await go(`#/project/${pid}/process`);
    const skProc = document.querySelector('[data-act="pstepAdd"]')?.dataset.proc || '';
    await act('pstepAdd', { proc: skProc });
    const skPs = $$('[data-act="pstepDel"]').map((x) => x.dataset.ps).pop() || '';
    await go(`#/project/${pid}/work`);
    const stepRows = () => $$('[data-act="stepDone"]').length;
    const sk0 = stepRows();
    const sr = $$('[data-act="stepRestore"]').pop();
    if (sr) { sr.click(); await wait(250); }
    const us = document.querySelector('.ctxmenu [data-act="unskipStep"]');
    if (us) { us.click(); await wait(300); }
    await closeMenu();
    record('work', 'stepRestore + unskipStep bring the sample into the step', !!sr && !!us && stepRows() === sk0 + 1, sr ? (us ? `rows ${sk0} -> ${stepRows()}` : 'menu row missing') : 'button missing');
    const skStep = $$('[data-act="stepDone"]').map((x) => x.dataset.step).pop() || '';
    await act('skipStep', { step: skStep });
    record('work', 'skipStep takes the sample out of the step', stepRows() === sk0, `rows ${sk0 + 1} -> ${stepRows()}`);
    await go(`#/project/${pid}/process`);
    await act('pstepDel', { proc: skProc, ps: skPs });
    await act('pstepDelOk', { proc: skProc, ps: skPs });
    await go(`#/project/${pid}/work`);
    await act('res', { step: sdStep });
    const ySug = document.getElementById('ySug');
    if (ySug) ySug.dataset.v = '42';
    await act('applyY');
    record('work', 'applyY copies the suggested yield', document.getElementById('yIn')?.value === '42', `yIn ${document.getElementById('yIn')?.value}`);
    await act('clearRes', { step: sdStep });
    if (dialogOpen()) await act('close');
    const dx = dl0();
    await act('xlsx');
    await wait(1500);
    record('work', 'xlsx downloads a file', dl0() === dx + 1 && /\.xlsx$/.test(downloads[dx] || ''), downloads.slice(dx).join(','));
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
    /* Fields of a step: add one to the first step, copy it into the new step, then take it off the first step again. */
    const sf = (name) => $$(`#dlg [data-sf="${name}"]`);
    const sfNames = () => $$('#dlg .sfname').map((x) => x.value);
    await act('pstepFields', { proc: procId, ps: psIds3[0] });
    sf('add')[0]?.click();
    const sfNew = $$('#dlg .sfname').pop();
    if (sfNew) sfNew.value = 'Smoke field';
    sf('done')[0]?.click();
    await wait(250);
    record('process', 'pstepFields adds a field', !!sfNew && !dialogOpen(), '');
    await act('pstepFields', { proc: procId, ps: lastPs });
    await act('pstepFieldsCopy', { ps: psIds3[0] });
    record('process', 'pstepFieldsCopy copies the field', sfNames().includes('Smoke field'), sfNames().join(','));
    sf('done')[0]?.click();
    await wait(250);
    await act('pstepFields', { proc: procId, ps: psIds3[0] });
    $$('#dlg .sfrow').find((r) => r.querySelector('.sfname').value === 'Smoke field')?.querySelector('[data-sf="del"]')?.click();
    record('process', 'a field without values can be deleted', !sfNames().includes('Smoke field'), sfNames().join(','));
    sf('done')[0]?.click();
    await wait(250);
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
    const ffs = document.querySelector(`[data-act="flowFromSteps"][data-proc="${procId}"]`);
    if (ffs) { ffs.click(); await wait(500); }
    const fts = () => document.querySelector(`[data-act="flowToSteps"][data-proc="${procId}"]`);
    record('process', 'flowFromSteps builds a flow', !!ffs && !!fts() && !fts().disabled, ffs ? `flowToSteps disabled ${fts()?.disabled}` : 'button missing');
    if (fts() && !fts().disabled) { fts().click(); await wait(300); }
    /* Every box was just made from a step, so it answers with a notice instead of the import review. */
    record('process', 'flowToSteps answers', dialogOpen() || toastOn(), `dialog ${dialogOpen()}, toast ${toastOn()}`);
    if (dialogOpen()) await act('close');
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


    /* overview: purpose and tasks */
    await go(`#/project/${pid}/overview`);
    await act('purposeEdit');
    const pe = document.querySelector('.tk-pedit textarea');
    record('overview', 'purposeEdit opens the editor', !!pe, '');
    if (pe) { pe.value = 'Smoke purpose'; pe.dispatchEvent(new Event('input', { bubbles: true })); }
    await act('purposeSave');
    record('overview', 'purposeSave shows the text', !document.querySelector('.tk-pedit') && document.body.innerText.includes('Smoke purpose'), '');
    await act('purposeEdit');
    await act('purposeCancel');
    record('overview', 'purposeCancel closes the editor', !document.querySelector('.tk-pedit'), '');
    const tm = document.querySelector('[data-act="taskMine"][data-v="1"]');
    const tmErr = errors.length;
    await act('taskMine', { v: '1' });
    const tmOn = document.querySelector('[data-act="taskMine"][data-v="1"]')?.getAttribute('aria-pressed');
    await act('taskMine', { v: '0' });
    /* The filter is drawn only when the project has more than one owner; then check that the click runs cleanly. */
    record('overview', 'taskMine filters the task list', tm ? tmOn === 'true' : errors.length === tmErr, tm ? `pressed ${tmOn}` : 'no filter on a one-owner project, ran without an error');
    await act('taskEdit');
    record('overview', 'taskEdit opens a dialog', dialogOpen() && !!document.getElementById('tkSave'), '');
    await act('taskSave');
    record('overview', 'taskSave closes the dialog', !dialogOpen(), '');
    if (dialogOpen()) await act('close');
    /* A step owner sees taskEdit; taskGo is the button other members see. */
    await act('taskGo', { proc: procId });
    record('overview', 'taskGo opens the process tab', here() === `#/project/${pid}/process`, here());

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

    /* export page */
    await go('#/export');
    const xk0 = document.querySelector('[data-act="xfmt"].on')?.dataset.k || 'pdf';
    await act('xfmt', { k: 'xlsx' });
    record('export', 'xfmt picks a format', !!document.querySelector('[data-act="xfmt"][data-k="xlsx"].on'), '');
    const dX = dl0();
    await act('doExport');
    await wait(2000);
    record('export', 'doExport downloads a file', dl0() === dX + 1 && /\.xlsx$/.test(downloads[dX] || ''), downloads.slice(dX).join(','));
    await act('xfmt', { k: xk0 });

    /* trash: the deleted sample, procedure and step of this project are there */
    await go('#/trash');
    await eff('trash', 'trashKind', { kind: 'sample' });
    await act('trashKind', { kind: '' });
    const trRows = () => $$(`[data-act="trashRestore"][data-pid="${pid}"]`).length;
    const tr0 = trRows();
    record('trash', 'trash holds this project\'s deleted items', tr0 >= 2, `rows ${tr0}`);
    await act('trashRestore', { pid });
    await wait(300);
    check('trash', 'trashRestore', trRows(), tr0 - 1);
    const pg = document.querySelector(`[data-act="trashPurge"][data-pid="${pid}"]`);
    if (pg) { pg.click(); await wait(300); }
    const pgOk = askBtn('submit');
    record('trash', 'trashPurge asks first', !!pg && !!pgOk, pg ? '' : 'button missing');
    if (pgOk) { pgOk.click(); await wait(400); }
    check('trash', 'trashPurge', trRows(), tr0 - 2);
    /* trashEmpty deletes every row for good, other projects' too: only check that it asks, then cancel. */
    const te = document.querySelector('[data-act="trashEmpty"]');
    const trAll = $$('[data-act="trashRestore"]').length;
    if (te) {
      te.click(); await wait(300);
      const teNo = askBtn('button');
      record('trash', 'trashEmpty asks first', !!teNo, '');
      if (teNo) teNo.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(300);
      check('trash', 'trashEmpty cancel keeps every row', $$('[data-act="trashRestore"]').length, trAll);
    } else record('trash', 'trashEmpty', false, 'button missing');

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
      await act('confirmDelChart');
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
