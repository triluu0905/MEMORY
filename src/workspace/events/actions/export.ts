import { register } from '.';
import { toast } from '../../core/feedback';
import { S } from '../../core/state';
import { fmt } from '../../core/util';
import { csv, dl } from '../../export/export-io';
import { languageMapping } from '../../../lib/i18n';
import { XO } from '../../export/report';
import { syncFormat } from '../../export/export-view';
import { toggleZoom, turn } from '../../export/report-pages';
import { doExport } from '../../export/export-run';
import { exportXlsx } from '../../export/zip-xlsx';

register('exportJson', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl('memory-lab.json', JSON.stringify(S, null, 2), 'application/json');
});

register('exportLanguageMap', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl('memory-language-map.json', JSON.stringify(languageMapping(), null, 2), 'application/json');
});

register('xlsx', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  (function () {
    var sp = XO.pid,
      ss = XO.sub;
    XO.pid = p.id;
    XO.sub = false;
    exportXlsx()
      .catch(function () {
        toast('Không xuất được Excel');
      })
      .then(function () {
        XO.pid = sp;
        XO.sub = ss;
      });
  })();
});

register('csv', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl((p.name || 'project').replace(/[^\w\-]+/g, '_') + '.csv', '﻿' + csv(p), 'text/csv');
});

register('xfmt', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  XO.fmt = b.dataset.k;
  syncFormat();
});

register('xpage', (ctx) => turn(Number(ctx.b.dataset.k)));

register('xzoom', () => toggleZoom());

register('doExport', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  doExport();
});
