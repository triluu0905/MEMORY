import { resultText } from '../../lib/result-fields';
import { fieldExport, numberOrText, trialStepOf } from '../../lib/field-export';
import { fdate, num } from '../core/util';
import { xList } from './report';
import { codeOf } from '../core/tree';
import { S } from '../core/state';
import { locale } from '../../lib/i18n';
import { E, charts } from '../calc/chart-plot';
import { TPL } from '../calc/chart-engine';
import { dl } from './export-io';
import { fname } from './export-run';
import { xesc, colL, nv, stepSheets } from './xlsx-steps';
import type { XSheet } from './xlsx-steps';
import { isPresent } from '../../lib/trial-progress';
/* -- tiny zip (store) + xlsx -- */
type ZipFile = { n: string; d: string | Uint8Array<ArrayBuffer> };
var CRC = (function () {
  var t: number[] = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array<ArrayBuffer>) {
  var c = 0xffffffff;
  for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files: ZipFile[]) {
  var enc = new TextEncoder(),
    parts: Uint8Array<ArrayBuffer>[] = [],
    cen: Uint8Array<ArrayBuffer>[] = [],
    off = 0;
  function u16(v: number) {
    return [v & 255, (v >> 8) & 255];
  }
  function u32(v: number) {
    return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  }
  files.forEach(function (f) {
    var nm = enc.encode(f.n),
      d = typeof f.d === 'string' ? enc.encode(f.d) : f.d,
      cr = crc32(d);
    var h = ([] as number[]).concat(
      [0x50, 0x4b, 3, 4],
      u16(20),
      u16(0x0800),
      u16(0),
      u16(0),
      u16(0),
      u32(cr),
      u32(d.length),
      u32(d.length),
      u16(nm.length),
      u16(0),
    );
    parts.push(new Uint8Array(h), nm, d);
    cen.push(
      new Uint8Array(
        ([] as number[]).concat(
          [0x50, 0x4b, 1, 2],
          u16(20),
          u16(20),
          u16(0x0800),
          u16(0),
          u16(0),
          u16(0),
          u32(cr),
          u32(d.length),
          u32(d.length),
          u16(nm.length),
          u16(0),
          u16(0),
          u16(0),
          u16(0),
          u32(0),
          u32(off),
        ),
      ),
      nm,
    );
    off += h.length + nm.length + d.length;
  });
  var cs = cen.reduce(function (a, b) {
    return a + b.length;
  }, 0);
  return new Blob(
    parts.concat(cen, [
      new Uint8Array(
        ([] as number[]).concat(
          [0x50, 0x4b, 5, 6],
          u16(0),
          u16(0),
          u16(files.length),
          u16(files.length),
          u32(cs),
          u32(off),
          u16(0),
        ),
      ),
    ]),
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  );
}
function xlsx(sheets: XSheet[]) {
  var ws = sheets.map(function (sh, si) {
    if (sh.raw) return sh.raw;
    var rows = sh.rows || [];
    var w = rows[0]
      ? rows[0].map(function (_, j) {
          return Math.min(
            60,
            Math.max(
              8,
              Math.max.apply(
                null,
                rows.map(function (r) {
                  return String(r[j] == null ? '' : r[j]).length;
                }),
              ) + 2,
            ),
          );
        })
      : [];
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">' +
      (sh.head
        ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
        : '') +
      '</sheetView></sheetViews>' +
      (w.length
        ? '<cols>' +
          w
            .map(function (x, j) {
              return (
                '<col min="' +
                (j + 1) +
                '" max="' +
                (j + 1) +
                '" width="' +
                x +
                '" customWidth="1"/>'
              );
            })
            .join('') +
          '</cols>'
        : '') +
      '<sheetData>' +
      rows
        .map(function (r, i) {
          return (
            '<row r="' +
            (i + 1) +
            '">' +
            r
              .map(function (v, j) {
                var ref = colL(j) + (i + 1),
                  st = sh.head && i === 0 ? ' s="1"' : '';
                if (typeof v === 'number' && isFinite(v))
                  return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
                return (
                  '<c r="' +
                  ref +
                  '" t="inlineStr"' +
                  st +
                  '><is><t xml:space="preserve">' +
                  xesc(v) +
                  '</t></is></c>'
                );
              })
              .join('') +
            '</row>'
          );
        })
        .join('') +
      '</sheetData></worksheet>'
    );
  });
  var files: ZipFile[] = [
    {
      n: '[Content_Types].xml',
      d:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        (sheets.some(function (x) {
          return x.drawing;
        })
          ? '<Default Extension="png" ContentType="image/png"/>'
          : '') +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        ws
          .map(function (_, i) {
            return (
              '<Override PartName="/xl/worksheets/sheet' +
              (i + 1) +
              '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            );
          })
          .join('') +
        '' +
        sheets
          .map(function (x, i) {
            return x.drawing
              ? '<Override PartName="/xl/drawings/drawing' +
                  (i + 1) +
                  '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
              : '';
          })
          .join('') +
        '</Types>',
    },
    {
      n: '_rels/.rels',
      d: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      n: 'xl/workbook.xml',
      d:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        sheets
          .map(function (s, i) {
            return (
              '<sheet name="' +
              xesc(s.name.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31)) +
              '" sheetId="' +
              (i + 1) +
              '" r:id="rId' +
              (i + 1) +
              '"/>'
            );
          })
          .join('') +
        '</sheets></workbook>',
    },
    {
      n: 'xl/_rels/workbook.xml.rels',
      d:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets
          .map(function (_, i) {
            return (
              '<Relationship Id="rId' +
              (i + 1) +
              '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
              (i + 1) +
              '.xml"/>'
            );
          })
          .join('') +
        '<Relationship Id="rId' +
        (sheets.length + 1) +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    },
    {
      n: 'xl/styles.xml',
      d: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FF1B3F3B"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2E5C57"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3EFEB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFD0CB"/></left><right style="thin"><color rgb="FFBFD0CB"/></right><top style="thin"><color rgb="FFBFD0CB"/></top><bottom style="thin"><color rgb="FFBFD0CB"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    },
  ];
  var mi = 0;
  ws.forEach(function (x, i) {
    files.push({ n: 'xl/worksheets/sheet' + (i + 1) + '.xml', d: x });
    var dw = sheets[i].drawing;
    if (dw) {
      files.push(
        {
          n: 'xl/worksheets/_rels/sheet' + (i + 1) + '.xml.rels',
          d:
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' +
            (i + 1) +
            '.xml"/></Relationships>',
        },
        { n: 'xl/drawings/drawing' + (i + 1) + '.xml', d: dw.xml },
      );
      var rl = '';
      dw.media.forEach(function (m, k) {
        mi++;
        files.push({ n: 'xl/media/image' + mi + '.png', d: m });
        rl +=
          '<Relationship Id="rId' +
          (k + 1) +
          '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image' +
          mi +
          '.png"/>';
      });
      files.push({
        n: 'xl/drawings/_rels/drawing' + (i + 1) + '.xml.rels',
        d:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          rl +
          '</Relationships>',
      });
    }
  });
  return zip(files);
}
async function exportXlsx() {
  var list = xList(),
    root = list[0],
    sh = await stepSheets(list);
  var ov = [
    ['Thuộc tính', 'Giá trị'],
    ['Dự án', root.name],
    ['Mã', codeOf(root)],
    ['Trạng thái', root.status === 'done' ? 'Hoàn thành' : 'Đang thực hiện'],
    ['Người thực hiện', S.user.name],
    ['Phòng lab', S.user.lab || ''],
    ['Ngày xuất', new Date().toLocaleString(locale())],
    ['Số dự án', list.length],
    [
      'Số mẫu',
      list.reduce(function (a, p) {
        return a + p.samples.length;
      }, 0),
    ],
  ];
  sh.push({ name: 'Tổng quan', rows: ov, head: true });
  var fields = fieldExport(list);
  var ex = [
    [
      'Mã dự án',
      'Dự án',
      'Mẫu',
      'Bước',
      'Ngày thực hiện',
      'Quy trình',
      'Tệp quy trình',
      'Hóa chất',
      'pH',
      'Nhiệt độ',
      'Đơn vị T',
      'Thời gian',
      'Đơn vị t',
      'Tốc độ khuấy (rpm)',
      'Độ ẩm (%)',
      'Áp suất',
      'Đơn vị P',
      'Nồng độ hóa chất',
      'm0',
      'Đơn vị m0',
      'm1',
      'Đơn vị m1',
      'Hiệu suất (%)',
      'Kết quả',
      'Hình ảnh',
      'Ghi chú',
      ...fields.heads,
    ],
  ];
  var chm = [
    ['Mã dự án', 'Mẫu', 'Bước', 'Hóa chất', 'Định lượng', 'Đơn vị', 'Nồng độ', 'Đơn vị nồng độ'],
  ];
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      s.steps.forEach(function (st, i) {
        if (!isPresent(st)) return;
        var c = st.cond || {},
          r = st.res || {},
          g = function (o: Record<string, any>, k: string) {
            return o[k] && o[k].v != null ? o[k] : { v: '', u: '' };
          };
        ex.push([
          codeOf(p),
          p.name,
          s.code,
          i + 1,
          fdate(s.date),
          st.procText,
          st.procFile ? st.procFile.name : '',
          st.chems
            .map(function (x) {
              return x.name + (x.amount ? ' (' + x.amount + ' ' + x.unit + ')' : '');
            })
            .join('; '),
          nv(c.pH),
          nv(g(c, 'temp').v),
          g(c, 'temp').u,
          nv(g(c, 'time').v),
          g(c, 'time').u,
          nv(g(c, 'stir').v),
          nv(g(c, 'hum').v),
          nv(g(c, 'pres').v),
          g(c, 'pres').u,
          st.chems
            .map(function (x) {
              var z = c.conc && c.conc[x.id];
              return z && z.v ? x.name + ': ' + z.v + ' ' + z.u : '';
            })
            .filter(Boolean)
            .join('; '),
          nv(g(r, 'm0').v),
          g(r, 'm0').u,
          nv(g(r, 'm1').v),
          g(r, 'm1').u,
          nv(r.yield),
          resultText(r).join('; '),
          st.images
            .map(function (x) {
              return x.name;
            })
            .join('; '),
          st.note,
          ...fields.texts(trialStepOf(p, s, i), st).map(numberOrText),
        ]);
        st.chems.forEach(function (x) {
          var z = (c.conc && c.conc[x.id]) || {};
          chm.push([codeOf(p), s.code, i + 1, x.name, nv(x.amount), x.unit, nv(z.v), z.u || '']);
        });
      });
    });
  });
  sh.push({ name: 'Thí nghiệm', rows: ex, head: true });
  sh.push({ name: 'Hóa chất', rows: chm, head: true });
  var ids = list.map(function (p) {
    return p.id;
  });
  charts()
    .filter(function (c) {
      return ids.indexOf(c.project) > -1;
    })
    .forEach(function (c, i) {
      var rows: unknown[][] = [];
      E(c)
        .tables(c)
        .forEach(function (t: any) {
          rows.push([t.name]);
          rows.push(
            t.cols.map(function (x: string[]) {
              return x[1];
            }),
          );
          (c.data[t.k] || []).forEach(function (r: unknown[]) {
            rows.push(
              t.cols.map(function (_: unknown, j: number) {
                return nv(r[j]);
              }),
            );
          });
          rows.push([]);
        });
      var o = E(c).run(c, TPL[c.tpl as keyof typeof TPL]);
      if (o.eq.length) {
        rows.push(['Kết quả']);
        o.eq.forEach(function (e: string) {
          rows.push([e]);
        });
      }
      sh.push({ name: 'BĐ' + (i + 1) + ' ' + c.name, rows: rows });
    });
  dl(fname('xlsx'), xlsx(sh));
}

export { exportXlsx };
