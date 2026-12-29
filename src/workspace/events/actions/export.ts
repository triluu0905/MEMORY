import { iconSvg } from '../../../ui/icon';
import { $ } from '../../core/util';
import { register } from '.';
import { toast } from '../../core/feedback';
import { S } from '../../core/state';
import { fmt } from '../../core/util';
import { render } from '../../core/render';
import { csv, dl } from '../../export/export-io';
import { XO, xLoad } from '../../export/report';
import { doExport } from '../../export/export-run';
import { exportXlsx } from '../../export/zip-xlsx';

register('xlsx', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  (function () {
    // The workbook reads the saved report fields of this project, not of the one last opened on the export page.
    var keep = {
      pid: XO.pid,
      sub: XO.sub,
      excluded: XO.excluded,
      hide: XO.hide,
      goal: XO.goal,
      concl: XO.concl,
      author: XO.author,
      font: XO.font,
      size: XO.size,
      loaded: XO.loaded,
    };
    XO.pid = p.id;
    XO.sub = false;
    xLoad();
    XO.excluded = [];
    exportXlsx()
      .catch(function () {
        toast('Không xuất được Excel');
      })
      .then(function () {
        Object.assign(XO, keep);
      });
  })();
});

register('csv', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl((p.name || 'project').replace(/[^\w\-]+/g, '_') + '.csv', '﻿' + csv(p), 'text/csv');
});

register('xfmt', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  // Change only the bar, so the options column keeps its scroll and focus.
  XO.fmt = b.dataset.k;
  document.querySelectorAll<HTMLElement>('[data-act="xfmt"]').forEach((x) => {
    x.classList.toggle('on', x === b);
    x.setAttribute('aria-pressed', String(x === b));
  });
  $('xbtn').innerHTML = iconSvg('down') + 'Xuất ' + b.textContent;
});

register('doExport', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  doExport();
});
