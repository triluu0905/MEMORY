import { translateText } from '../../../lib/i18n';
import { btnClass } from '../../../ui/button';
import { register } from '.';
import { go, route } from '../../core/route';
import { condVal, finalYield, findP, walk } from '../../core/tree';
import { pushUndo, toast } from '../../core/feedback';
import { S, save } from '../../core/state';
import { $, esc, fmt } from '../../core/util';
import { render } from '../../core/render';
import { closeDlg, dhead, openDlg } from '../../dialogs/dialogs';
import { dl } from '../../export/export-io';
import { chartSVG, charts, defSet, findC, newChart } from '../../calc/chart-plot';
import { redraw, sheetHTML, svgPng } from '../../calc/chart';
import { TPL } from '../../calc/chart-engine';

register('newChart', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var nc = newChart(b.dataset.k as string, S.lastP && findP(S.lastP) ? S.lastP : null);
  charts().unshift(nc);
  save();
  go('chart', nc.id);
});

register('addRow', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc1 = findC(route.id);
  cc1.data[b.dataset.t as string].push([]);
  $('sheets').innerHTML = sheetHTML(cc1);
  redraw();
});

register('delRow', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc2 = findC(route.id);
  cc2.data[b.dataset.t as string].splice(Number(b.dataset.i), 1);
  $('sheets').innerHTML = sheetHTML(cc2);
  redraw();
});

register('clrSheet', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc3 = findC(route.id);
  cc3.data[b.dataset.t as string] = [[], [], [], [], []];
  $('sheets').innerHTML = sheetHTML(cc3);
  redraw(true);
});

register('addSer', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc4 = findC(route.id);
  cc4.params.sn.push('Chuỗi ' + (cc4.params.sn.length + 1));
  $('sheets').innerHTML = sheetHTML(cc4);
  redraw(true);
});

register('delSer', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc5 = findC(route.id),
    j = Number(b.dataset.j);
  cc5.params.sn.splice(j, 1);
  cc5.data.d.forEach(function (r: unknown[]) {
    r.splice(j + 1, 1);
  });
  $('sheets').innerHTML = sheetHTML(cc5);
  redraw(true);
});

register('resetSet', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc6 = findC(route.id);
  cc6.set = defSet(cc6.tpl);
  save();
  render();
});

register('delChart', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc7 = findC(route.id);
  openDlg(
    dhead('Xác nhận', 'Xóa biểu đồ “' + esc(cc7.name) + '”?') +
      '<div class="db"><div class="hint">Bảng số liệu và tùy chỉnh của biểu đồ sẽ bị xóa.</div></div><div class="df"><button ' +
      btnClass() +
      ' data-act="close">Hủy</button><button ' +
      btnClass(['dg']) +
      ' data-act="confirmDelChart">Xóa</button></div>',
  );
});

register('confirmDelChart', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cl = charts(),
    cdi = cl.findIndex(function (c) {
      return c.id === route.id;
    }),
    cdel = cl[cdi],
    // Before the delete: afterwards a typed name is no longer known as typed, and would be translated.
    shown = cdel && translateText(cdel.name);
  S.charts = cl.filter(function (c) {
    return c.id !== route.id;
  });
  save();
  closeDlg();
  go('chart');
  if (cdel) pushUndo('Đã xóa biểu đồ “' + shown + '”');
});

register('chartPng', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc8 = findC(route.id);
  svgPng(
    chartSVG(cc8, 1000, 600).svg,
    (cc8.name || 'chart')
      .replace(/[đĐ]/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w]+/g, '_') + '.png',
    2,
  );
});

register('chartSvg', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc9 = findC(route.id);
  dl(
    (cc9.name || 'chart')
      .replace(/[đĐ]/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w]+/g, '_') + '.svg',
    chartSVG(cc9, 1000, 600).svg,
    'image/svg+xml',
  );
});

register('fromProj', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var cc10 = findC(route.id),
    pp = cc10.project ? findP(cc10.project) : null;
  if (!pp) {
    toast('Hãy gắn biểu đồ với một dự án trước');
    return;
  }
  var rows: string[][] = [];
  walk([pp], function (x) {
    x.samples.forEach(function (sm) {
      var tv = condVal(sm, 'temp'),
        yv = finalYield(sm);
      if (tv != null && yv != null) rows.push([fmt(tv, 2), fmt(yv, 2)]);
    });
  });
  if (!rows.length) {
    toast('Dự án chưa có mẫu đủ nhiệt độ và hiệu suất');
    return;
  }
  cc10.params.xn = 'Nhiệt độ (°C)';
  cc10.params.sn = ['Hiệu suất (%)'];
  cc10.data.d = rows.sort(function (a, b2) {
    return Number(a[0]) - Number(b2[0]);
  });
  save();
  render();
});

register('switchTpl', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  e.preventDefault();
  var cc11 = findC(route.id);
  cc11.tpl = b.dataset.k;
  cc11.name = TPL[b.dataset.k as keyof typeof TPL].name;
  save();
  render();
});
