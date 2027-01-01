import { iconSvg } from '../../ui/icon';
import { fieldsForNewStep } from '../../lib/step-fields';
import { btnClass, xClass } from '../../ui/button';
import { findP, touch } from '../core/tree';
import { route } from '../core/route';
import { procById, procSamples } from '../project/process';
import { closeDlg, dhead, openDlg } from './dialogs';
import { $, esc, uid } from '../core/util';
import { chem, logA, save, step } from '../core/state';
import { pushUndo } from '../core/feedback';
import { render } from '../core/render';
import type { Sample } from '../../lib/workspace-types';
/** One imported step: title, how-to text, and an optional linked flow box id. */
type ImpRow = { t: string; d: string; n?: string };
type FlowNode = { id: string; stepId?: string };
function unzipEntry(buf: ArrayBuffer, name: string): Promise<string> {
  var u = new Uint8Array(buf),
    dv = new DataView(buf),
    e = -1;
  for (var i = u.length - 22; i >= 0 && i > u.length - 70000; i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      e = i;
      break;
    }
  if (e < 0) return Promise.reject('zip');
  var n = dv.getUint16(e + 10, true),
    o = dv.getUint32(e + 16, true),
    td = new TextDecoder();
  for (var k = 0; k < n; k++) {
    var meth = dv.getUint16(o + 10, true),
      cs = dv.getUint32(o + 20, true),
      fl = dv.getUint16(o + 28, true),
      xl = dv.getUint16(o + 30, true),
      cl = dv.getUint16(o + 32, true),
      lo = dv.getUint32(o + 42, true),
      fn = td.decode(u.subarray(o + 46, o + 46 + fl));
    if (fn === name) {
      var ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true),
        data = u.subarray(ds, ds + cs);
      if (meth === 0) return Promise.resolve(td.decode(data));
      return new Response(
        new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
      ).text();
    }
    o += 46 + fl + xl + cl;
  }
  return Promise.reject('nf');
}
function docxText(buf: ArrayBuffer): Promise<string> {
  return unzipEntry(buf, 'word/document.xml').then(function (xml) {
    var d = new DOMParser().parseFromString(xml, 'application/xml'),
      W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      ps = d.getElementsByTagNameNS(W, 'p'),
      out = [];
    var av = function (el: Element | null | undefined) {
      return el ? el.getAttributeNS(W, 'val') || el.getAttribute('w:val') || '' : '';
    };
    for (var i = 0; i < ps.length; i++) {
      var pp = ps[i],
        t = Array.prototype.map
          .call(pp.getElementsByTagNameNS(W, 't'), function (x) {
            return x.textContent;
          })
          .join('')
          .trim();
      if (!t) {
        out.push('');
        continue;
      }
      var sv = av(pp.getElementsByTagNameNS(W, 'pStyle')[0]),
        num = pp.getElementsByTagNameNS(W, 'numPr')[0],
        lvl = num ? +(av(num.getElementsByTagNameNS(W, 'ilvl')[0]) || 0) : -1;
      if (/heading|title/i.test(sv)) out.push('# ' + t);
      else if (lvl === 0) out.push('§ ' + t);
      else if (lvl > 0) out.push('- ' + t);
      else out.push(t);
    }
    return out.join('\n');
  });
}
function readProc(file: File): Promise<string> {
  var n = file.name.toLowerCase();
  if (/\.docx$/.test(n)) return file.arrayBuffer().then(docxText);
  if (/\.(txt|md|csv|text)$/.test(n) || /^text\//.test(file.type)) return file.text();
  return Promise.reject('fmt');
}
var IMP: any = null;
function impDlg() {
  if (!IMP) return;
  var p = findP(route.id),
    pr = p && procById(p, IMP.proc);
  if (!pr) {
    IMP = null;
    return;
  }
  var h = dhead('Nhập quy trình', 'Nhập vào “' + esc(pr.name) + '”') + '<div class="db">';
  if (IMP.stage === 'paste') {
    h +=
      '<div class="hint">Dán văn bản quy trình. Dòng tiêu đề (Bước 1, 1., #) tách thành từng bước.</div><textarea class="pin" rows="10" data-imptext aria-label="Văn bản quy trình" placeholder="Dán văn bản quy trình tại đây">' +
      esc(IMP.text || '') +
      '</textarea><div class="prow"><button type="button" ' +
      btnClass(['pri']) +
      ' data-act="impParse">Tách thành các bước</button></div></div>';
    $('dlg').innerHTML = h;
    return;
  }
  h +=
    '<div class="hint">Kiểm tra ' +
    IMP.rows.length +
    ' bước. Sửa tên, cách thực hiện, gộp hoặc xóa trước khi áp dụng.</div><div class="improws">';
  IMP.rows.forEach(function (r: ImpRow, i: number) {
    h +=
      '<div class="improw"><b>' +
      (i + 1) +
      '</b><div><input class="pin" value="' +
      esc(r.t) +
      '" data-impt="' +
      i +
      '" aria-label="Tên bước ' +
      (i + 1) +
      '"><textarea class="pin pdet" rows="3" data-impd="' +
      i +
      '" aria-label="Cách thực hiện bước ' +
      (i + 1) +
      '">' +
      esc(r.d) +
      '</textarea></div><div class="impb">' +
      (i
        ? '<button type="button" ' +
          xClass() +
          ' data-act="impMerge" data-i="' +
          i +
          '" title="Gộp vào bước trên" aria-label="Gộp vào bước trên">↑+</button>'
        : '') +
      '<button type="button" ' +
      xClass() +
      ' data-act="impDel" data-i="' +
      i +
      '" aria-label="Xóa bước nhập ' +
      (i + 1) +
      '">' +
      iconSvg('x') +
      '</button></div></div>';
  });
  h +=
    '</div><div class="prow"><label class="phint"><input type="radio" name="impmode" data-impmode="append"' +
    (IMP.mode === 'append' ? ' checked' : '') +
    '> Thêm vào cuối</label><label class="phint"><input type="radio" name="impmode" data-impmode="map"' +
    (IMP.mode === 'map' ? ' checked' : '') +
    '> Ghi đè các bước hiện có theo thứ tự (giữ số liệu)</label></div><div class="prow"><button type="button" ' +
    btnClass() +
    ' data-act="impBack">Quay lại</button><button type="button" ' +
    btnClass(['pri']) +
    ' data-act="impApply"' +
    (IMP.rows.length ? '' : ' disabled') +
    '>Áp dụng ' +
    IMP.rows.length +
    ' bước</button></div></div>';
  $('dlg').innerHTML = h;
}
function impOpen(procId: string, stage: string, text?: string, rows?: ImpRow[]) {
  IMP = { proc: procId, stage: stage, text: text || '', rows: rows || [], mode: 'append' };
  openDlg('');
  impDlg();
}
function impApply() {
  var p = findP(route.id),
    pr = p && IMP && procById(p, IMP.proc);
  if (!p || !pr) return;
  var rows = IMP.rows.filter(function (r: ImpRow) {
    return r.t.trim() || r.d.trim();
  });
  if (!rows.length) return;
  var sm = procSamples(p, pr),
    mode = IMP.mode;
  var linkBox = function (r: ImpRow, stp: { id: string }) {
    if (!r.n || !pr.flow) return;
    var nd = pr.flow.nodes.filter(function (x: FlowNode) {
      return x.id === r.n;
    })[0];
    if (!nd) return;
    pr.flow.nodes.forEach(function (x: FlowNode) {
      if (x.stepId === stp.id) delete x.stepId;
    });
    nd.stepId = stp.id;
  };
  const before = pr.steps.slice();
  rows.forEach(function (r: ImpRow, i: number) {
    var ex = mode === 'map' ? pr.steps[i] : null;
    if (ex) {
      ex.title = r.t.trim() || ex.title;
      ex.detail = r.d;
      linkBox(r, ex);
      return;
    }
    const fields = fieldsForNewStep(before, uid);
    var ns = {
      id: uid(),
      title: r.t.trim(),
      detail: r.d,
      assigneeIds: [],
      due: null,
      taskNote: '',
      ...(fields ? { fields } : {}),
    };
    pr.steps.push(ns);
    linkBox(r, ns);
    sm.forEach(function (x: Sample) {
      x.steps.push(step({ chems: [chem('', '', 'g')], skip: true }));
    });
  });
  if (IMP.file) pr.srcName = String(IMP.file).slice(0, 200);
  touch(p);
  logA('Nhập ' + rows.length + ' bước vào quy trình <b>' + esc(pr.name) + '</b>', p.id);
  pushUndo('Đã nhập ' + rows.length + ' bước');
  IMP = null;
  closeDlg();
  save();
  render();
}

export { readProc, IMP, impDlg, impOpen, impApply };
