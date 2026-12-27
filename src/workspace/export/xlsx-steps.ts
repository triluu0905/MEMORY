import { resultText } from '../../lib/result-fields';
import { fieldExport, numberOrText, trialStepOf } from '../../lib/field-export';
import { codeOf } from '../core/tree';
import { num } from '../core/util';
import { isPresent } from '../../lib/trial-progress';
import type { Project } from '../../lib/workspace-types';
type XCell = { j: number; v: unknown; s: number };
type Thumb = { data: Uint8Array<ArrayBuffer>; w: number; h: number };
/** One workbook sheet: prebuilt XML (`raw`, with optional images) or plain rows. */
export interface XSheet {
  name: string;
  raw?: string;
  rows?: unknown[][];
  head?: boolean;
  drawing?: { xml: string; media: Uint8Array<ArrayBuffer>[] };
}
/* -- per-step result sheets, laid out like the lab's sample workbook -- */
var XML_ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
function xesc(s: unknown) {
  return String(s == null ? '' : s)
    .replace(/[&<>"]/g, function (c) {
      return XML_ESC[c];
    })
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
function colL(i: number) {
  var s = '';
  i++;
  while (i > 0) {
    var m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}
function nv(v: unknown) {
  var n = num(v);
  return n == null ? (v == null ? '' : String(v)) : n;
}
/* style ids defined in zip-xlsx styles.xml */
var ST = { title: 2, head: 3, body: 4, mid: 5 };
var TH = 64,
  GAP = 4,
  PER_ROW = 2,
  IMG_COL_W = PER_ROW * (TH + GAP) + GAP;
function widthPx(w: number) {
  return Math.trunc(w * 7 + 5);
}
function colW(px: number) {
  return Math.max(8, Math.round(((px - 5) / 7) * 100) / 100);
}
function withUnit(o: { v?: unknown; u?: string } | null | undefined) {
  return o && o.v != null && o.v !== '' ? String(o.v) + (o.u ? ' ' + o.u : '') : '';
}
function lines(text: unknown, width: number) {
  var n = 0;
  String(text == null ? '' : text)
    .split('\n')
    .forEach(function (t) {
      n += Math.max(1, Math.ceil((t.length * 1.15) / Math.max(4, width)));
    });
  return n;
}
function sheetName(p: Project, used: Record<string, number>) {
  var b =
      (codeOf(p) + ' ' + p.name)
        .replace(/[\\\/\?\*\[\]:]/g, ' ')
        .trim()
        .slice(0, 31) || 'Du an',
    n = b,
    i = 2;
  while (used[n.toLowerCase()]) {
    var sx = ' ' + i++;
    n = b.slice(0, 31 - sx.length) + sx;
  }
  used[n.toLowerCase()] = 1;
  return n;
}
async function thumb(src: string): Promise<Thumb | null> {
  try {
    var r = await fetch(src, { credentials: 'same-origin' });
    if (!r.ok) return null;
    var bm = await createImageBitmap(await r.blob());
    var k = Math.min(1, (TH * 2) / Math.max(bm.width, bm.height));
    var w = Math.max(1, Math.round(bm.width * k)),
      h = Math.max(1, Math.round(bm.height * k)),
      c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.drawImage(bm, 0, 0, w, h);
    var b = await new Promise<Blob | null>(function (ok) {
      c.toBlob(ok, 'image/png');
    });
    if (!b) return null;
    var sc = Math.min(TH / w, TH / h, 1);
    return {
      data: new Uint8Array(await b.arrayBuffer()),
      w: Math.round(w * sc),
      h: Math.round(h * sc),
    };
  } catch (e) {
    return null;
  }
}
async function projectSheet(
  p: Project,
  used: Record<string, number>,
  hasTime: boolean,
  hasHum: boolean,
): Promise<XSheet> {
  var cols: [string, number][] = [
    ['Mã mẫu', 10],
    ['Trạng thái', 11],
    ['Cách làm', 24],
    ['Hóa chất', 22],
    ['Định lượng', 10],
    ['Đơn vị', 8],
    ['Nồng độ', 10],
    ['Đơn vị', 8],
  ];
  var cond = ['pH', 'temp', 'pres', 'stir'].concat(hasTime ? ['time'] : [], hasHum ? ['hum'] : []);
  cond.forEach(function () {
    cols.push(['', 13]);
  });
  var iCond = 8,
    iRes = 8 + cond.length,
    iImg = iRes + 1,
    iNote = iRes + 2;
  cols.push(['Kết quả', 24], ['Hình ảnh', colW(IMG_COL_W)], ['Ghi chú', 24]);
  // One column per step field after the note; a step without the field leaves its column empty.
  var fields = fieldExport([p]),
    iField = cols.length,
    fieldCols = fields.heads.map((_, k) => iField + k);
  fields.heads.forEach((name) => cols.push([name, 16]));
  var last = cols.length - 1,
    cx = [0];
  cols.forEach(function (c) {
    cx.push(cx[cx.length - 1] + widthPx(c[1]));
  });
  var rows: { r: number; ht: number; cells: XCell[] }[] = [],
    merges = [],
    pics: {
      col: number;
      colOff: number;
      row: number;
      rowOff: number;
      w: number;
      h: number;
      id: number;
    }[] = [],
    media: Uint8Array<ArrayBuffer>[] = [],
    rowTop = [0],
    cache: Record<string, Thumb | null> = {};
  function addRow(ht: number, cells: XCell[]) {
    var r = rows.length + 1;
    rows.push({ r: r, ht: ht, cells: cells });
    rowTop.push(rowTop[rowTop.length - 1] + (ht * 4) / 3);
    return r;
  }
  function cell(j: number, v: unknown, s: number): XCell {
    return { j: j, v: v, s: s };
  }
  var multi =
      p.processes.filter(function (pr) {
        return p.samples.some(function (s) {
          return s.processId === pr.id;
        });
      }).length > 1,
    usedProc: Record<string, number> = {};
  for (var pi = 0; pi < p.processes.length; pi++) {
    var pr = p.processes[pi],
      sams = p.samples.filter(function (s) {
        return s.processId === pr.id;
      });
    if (!sams.length) continue;
    usedProc[pr.id] = 1;
    for (var gi = 0; gi < pr.steps.length; gi++) {
      var ttl = 'Bước ' + (gi + 1) + (pr.steps[gi].title ? ' - ' + pr.steps[gi].title : '');
      if (multi) ttl = pr.name + ' · ' + ttl;
      var tr = addRow(
        24,
        [cell(0, ttl, ST.title)].concat(
          cols.slice(1).map(function (_, k) {
            return cell(k + 1, '', ST.title);
          }),
        ),
      );
      merges.push('A' + tr + ':' + colL(last) + tr);
      var has = fields.has(pr.steps[gi]);
      var hr = addRow(
        Math.max(30, ...fields.heads.map((name, k) => (has[k] ? lines(name, 16) * 15 : 0))),
        cols.map(function (c, j) {
          return cell(
            j,
            j >= iField && !has[j - iField]
              ? ''
              : j >= iCond && j < iRes
                ? j === iCond
                  ? 'Điều kiện'
                  : ''
                : j >= iField && j < iField + fields.heads.length
                  ? c[0]
                  : c[0] === 'Định lượng'
                    ? 'Định lượng - Đơn vị'
                    : c[0] === 'Nồng độ'
                      ? 'Nồng độ - Đơn vị'
                      : j === 5 || j === 7
                        ? ''
                        : c[0],
            ST.head,
          );
        }),
      );
      merges.push(
        'E' + hr + ':F' + hr,
        'G' + hr + ':H' + hr,
        colL(iCond) + hr + ':' + colL(iRes - 1) + hr,
      );
      var shown = 0;
      for (var si = 0; si < sams.length; si++) {
        var s = sams[si],
          st = s.steps[gi];
        if (!isPresent(st)) continue;
        if (shown++) addRow(10, []);
        var c = st.cond || {},
          r = st.res || {},
          ch = st.chems.length ? st.chems : [null],
          n = ch.length;
        var proc =
          st.procText + (st.procFile ? (st.procText ? '\n' : '') + 'Tệp: ' + st.procFile.name : '');
        var cv = cond.map(function (k) {
          return k === 'pH'
            ? c.pH !== undefined && c.pH !== '' && c.pH != null
              ? 'pH ' + c.pH
              : ''
            : k === 'stir'
              ? c.stir && c.stir.v
                ? c.stir.v + ' rpm'
                : ''
              : k === 'hum'
                ? c.hum && c.hum.v
                  ? c.hum.v + ' %'
                  : ''
                : withUnit(c[k]);
        });
        var res = resultText(r),
          own = fields.texts(pr.steps[gi], st);
        var embedded = [],
          plain = [];
        for (var ii = 0; ii < st.images.length; ii++) {
          var im = st.images[ii],
            t = null;
          if (im.src && !/\.(pdf|csv|xlsx|txt)$/i.test(im.name || '')) {
            t = cache[im.src] || (cache[im.src] = await thumb(im.src));
          }
          if (t) embedded.push(t);
          else plain.push(im.name);
        }
        var imgText = embedded.length ? '' : plain.join('\n'),
          nrows = Math.ceil(embedded.length / PER_ROW),
          imgPt = embedded.length ? (nrows * (TH + GAP) + GAP) * 0.75 : 0;
        var need =
          Math.max(
            lines(proc, cols[2][1]),
            lines(res.join('\n'), cols[iRes][1]),
            lines(imgText, cols[iImg][1]),
            lines(st.note, cols[iNote][1]),
            ...own.map((t) => lines(t, 16)),
          ) * 15;
        var first = rows.length + 1;
        for (var k = 0; k < n; k++) {
          var x = ch[k],
            z = (x && c.conc && c.conc[x.id]) || {};
          var rl = Math.max(x ? lines(x.name, cols[3][1]) : 1, 1) * 15;
          var ht = Math.max(20, rl, Math.ceil(Math.max(need, imgPt) / n));
          var cells = [
            cell(3, x ? x.name : '', ST.body),
            cell(4, x ? nv(x.amount) : '', ST.mid),
            cell(5, x ? x.unit : '', ST.mid),
            cell(6, x ? nv(z.v) : '', ST.mid),
            cell(7, x && z.v ? z.u || '' : '', ST.mid),
          ];
          if (k === 0) {
            cells.push(
              cell(0, s.code, ST.mid),
              cell(1, st.done ? 'Xong' : 'Chưa xong', ST.mid),
              cell(2, proc, ST.body),
            );
            cond.forEach(function (_, m) {
              cells.push(cell(iCond + m, cv[m], ST.mid));
            });
            cells.push(
              cell(iRes, res.join('\n'), ST.body),
              cell(iImg, imgText, ST.body),
              cell(iNote, st.note, ST.body),
              ...own.map((t, m) => cell(iField + m, numberOrText(t), ST.mid)),
            );
          } else {
            [0, 1, 2]
              .concat(
                cond.map(function (_, m) {
                  return iCond + m;
                }),
                [iRes, iImg, iNote],
                fieldCols,
              )
              .forEach(function (j) {
                cells.push(cell(j, '', j === 2 || (j >= iRes && j < iField) ? ST.body : ST.mid));
              });
          }
          addRow(ht, cells);
        }
        if (n > 1)
          [0, 1, 2]
            .concat(
              cond.map(function (_, m) {
                return iCond + m;
              }),
              [iRes, iImg, iNote],
              fieldCols,
            )
            .forEach(function (j) {
              merges.push(colL(j) + first + ':' + colL(j) + (first + n - 1));
            });
        embedded.forEach(function (t, e) {
          var y = rowTop[first - 1] + GAP + Math.floor(e / PER_ROW) * (TH + GAP),
            ri = first - 1;
          while (ri < first - 1 + n - 1 && rowTop[ri + 1] <= y) ri++;
          pics.push({
            col: iImg,
            colOff: GAP + (e % PER_ROW) * (TH + GAP),
            row: ri,
            rowOff: Math.max(0, Math.round(y - rowTop[ri])),
            w: t.w,
            h: t.h,
            id: media.length,
          });
          media.push(t.data);
        });
      }
    }
  }
  var data = rows.length ? rows : [];
  if (!rows.length) {
    var er = addRow(20, [cell(0, 'Chưa có mẫu thí nghiệm trong dự án này.', ST.body)]);
  }
  var sx =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>' +
    cols
      .map(function (c, j) {
        return (
          '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + c[1] + '" customWidth="1"/>'
        );
      })
      .join('') +
    '</cols><sheetData>' +
    rows
      .map(function (row) {
        var by: Record<number, XCell> = {};
        row.cells.forEach(function (c) {
          by[c.j] = c;
        });
        var out = '';
        for (var j = 0; j <= last; j++) {
          var c = by[j];
          if (!c) continue;
          var ref = colL(j) + row.r,
            st = ' s="' + c.s + '"';
          out +=
            typeof c.v === 'number' && isFinite(c.v)
              ? '<c r="' + ref + '"' + st + '><v>' + c.v + '</v></c>'
              : c.v === '' || c.v == null
                ? '<c r="' + ref + '"' + st + '/>'
                : '<c r="' +
                  ref +
                  '" t="inlineStr"' +
                  st +
                  '><is><t xml:space="preserve">' +
                  xesc(c.v) +
                  '</t></is></c>';
        }
        return '<row r="' + row.r + '" ht="' + row.ht + '" customHeight="1">' + out + '</row>';
      })
      .join('') +
    '</sheetData>' +
    (merges.length
      ? '<mergeCells count="' +
        merges.length +
        '">' +
        merges
          .map(function (m) {
            return '<mergeCell ref="' + m + '"/>';
          })
          .join('') +
        '</mergeCells>'
      : '') +
    (pics.length ? '<drawing r:id="rId1"/>' : '') +
    '</worksheet>';
  var dr = pics.length
    ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      pics
        .map(function (q, i) {
          var cxE = q.w * 9525,
            cyE = q.h * 9525;
          return (
            '<xdr:oneCellAnchor><xdr:from><xdr:col>' +
            q.col +
            '</xdr:col><xdr:colOff>' +
            q.colOff * 9525 +
            '</xdr:colOff><xdr:row>' +
            q.row +
            '</xdr:row><xdr:rowOff>' +
            q.rowOff * 9525 +
            '</xdr:rowOff></xdr:from><xdr:ext cx="' +
            cxE +
            '" cy="' +
            cyE +
            '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' +
            (i + 2) +
            '" name="Hình ' +
            (i + 1) +
            '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId' +
            (q.id + 1) +
            '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
            cxE +
            '" cy="' +
            cyE +
            '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>'
          );
        })
        .join('') +
      '</xdr:wsDr>'
    : '';
  return {
    name: sheetName(p, used),
    raw: sx,
    drawing: pics.length ? { xml: dr, media: media } : undefined,
  };
}
async function stepSheets(list: Project[]) {
  var used: Record<string, number> = {},
    hasTime = false,
    hasHum = false;
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      s.steps.forEach(function (st) {
        var c = st.cond || {};
        if (c.time && c.time.v) hasTime = true;
        if (c.hum && c.hum.v) hasHum = true;
      });
    });
  });
  var out: XSheet[] = [];
  for (var i = 0; i < list.length; i++) {
    if (!list[i].samples.length && list.length > 1) continue;
    out.push(await projectSheet(list[i], used, hasTime, hasHum));
  }
  return out;
}

export { xesc, colL, nv, stepSheets };
