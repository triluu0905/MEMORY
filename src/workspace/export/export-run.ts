import { codeOf, findP } from '../core/tree';
import { XO } from './report';
import { PAGE_H, PAGE_W, inlineImages, painted, standaloneCss } from './report-pages';
import { $, esc } from '../core/util';
import { language } from '../../lib/i18n';
import { toast } from '../core/feedback';
import { exportXlsx } from './zip-xlsx';
import { dl } from './export-io';
function fname(ext) {
  var p = findP(XO.pid);
  return (
    'MEMORY_' +
    codeOf(p) +
    '_' +
    p.name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^\w]+/g, '_')
      .slice(0, 40) +
    '.' +
    ext
  );
}
/** The painted report as a detached copy that needs nothing from the app: pictures inside, preview-only styles gone. */
async function reportCopy(): Promise<HTMLElement> {
  await painted();
  var copy = $('paper').cloneNode(true) as HTMLElement;
  copy.classList.remove('sheets');
  copy.style.zoom = '';
  await inlineImages(copy);
  return copy;
}
/** Draws the report through an SVG image. `sheet(i)` returns one A4 page, `whole()` all of them on one canvas. */
async function reportCanvas() {
  var copy = await reportCopy(),
    H = parseFloat(copy.style.height),
    n = Math.round(H / PAGE_H),
    svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      PAGE_W +
      '" height="' +
      H +
      '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' +
      (await standaloneCss()) +
      '</style>' +
      new XMLSerializer().serializeToString(copy) +
      '</div></foreignObject></svg>',
    img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  function draw(top, h) {
    var c = document.createElement('canvas');
    c.width = PAGE_W * 2;
    c.height = h * 2;
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.scale(2, 2);
    x.drawImage(img, 0, -top);
    return c;
  }
  // An SVG image loads its embedded fonts after decode() and gives no signal, so redraw until the page stops changing.
  for (var last = '', same = 0, i = 0; i < 25 && (same < 3 || i < 6); i++) {
    var now = draw(0, PAGE_H).toDataURL('image/jpeg', 0.5);
    same = now === last ? same + 1 : 0;
    last = now;
    await new Promise(function (ok) {
      setTimeout(ok, 120);
    });
  }
  return {
    pages: n,
    sheet: function (i) {
      return draw(i * PAGE_H, PAGE_H);
    },
    whole: function () {
      return draw(0, H);
    },
  };
}
/** One HTML file that opens offline and prints to A4 with real, selectable text. */
async function reportFile(): Promise<string> {
  var copy = await reportCopy();
  copy.querySelectorAll('.rp-sp,.rp-pf').forEach(function (e) {
    e.remove(); // the browser makes its own pages when this file is printed
  });
  copy.style.height = '';
  copy.classList.add('alone');
  return (
    '<!DOCTYPE html><html lang="' +
    language() +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc('MEMORY · ' + findP(XO.pid).name) +
    '</title><style>' +
    (await standaloneCss()) +
    '</style></head><body>' +
    copy.outerHTML +
    '</body></html>'
  );
}
function b64bin(d) {
  var s = atob(d.split(',')[1]),
    u = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function pdfFromSheets(sheets) {
  var pw = 595.28,
    ph = 841.89,
    pages = [],
    enc = new TextEncoder();
  for (var k = 0; k < sheets.pages; k++)
    pages.push(b64bin(sheets.sheet(k).toDataURL('image/jpeg', 0.92)));
  var objs = [],
    n = pages.length;
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] =
    '<< /Type /Pages /Kids [' +
    pages
      .map(function (_, i) {
        return 3 + i * 3 + ' 0 R';
      })
      .join(' ') +
    '] /Count ' +
    n +
    ' >>';
  var chunks = [],
    off = 0,
    xref = [];
  function add(s) {
    var b = typeof s === 'string' ? enc.encode(s) : s;
    chunks.push(b);
    off += b.length;
  }
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  var put = function (id, body) {
    xref[id] = off;
    add(id + ' 0 obj\n');
    if (typeof body === 'string') add(body + '\nendobj\n');
    else {
      body.forEach(add);
      add('\nendobj\n');
    }
  };
  put(1, objs[1]);
  put(2, objs[2]);
  pages.forEach(function (jpg, i) {
    var pid = 3 + i * 3,
      cid = pid + 1,
      iid = pid + 2,
      cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im' + i + ' Do Q';
    put(
      pid,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        pw +
        ' ' +
        ph +
        '] /Resources << /XObject << /Im' +
        i +
        ' ' +
        iid +
        ' 0 R >> >> /Contents ' +
        cid +
        ' 0 R >>',
    );
    put(cid, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    put(iid, [
      '<< /Type /XObject /Subtype /Image /Width ' +
        PAGE_W * 2 +
        ' /Height ' +
        PAGE_H * 2 +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        jpg.length +
        ' >>\nstream\n',
      jpg,
      '\nendstream',
    ]);
  });
  var total = 3 + n * 3,
    xo = off;
  add('xref\n0 ' + total + '\n0000000000 65535 f \n');
  for (var i = 1; i < total; i++) add(String(xref[i]).padStart(10, '0') + ' 00000 n \n');
  add('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xo + '\n%%EOF');
  return { blob: new Blob(chunks, { type: 'application/pdf' }), pages: n };
}
async function doExport() {
  var b = $('xbtn'),
    t = $('xbtnt');
  if (!XO.pid || !b) return;
  b.disabled = true;
  var old = t.textContent;
  t.textContent = 'Đang tạo tệp…';
  try {
    if (XO.fmt === 'xlsx') await exportXlsx();
    else if (XO.fmt === 'html') dl(fname('html'), await reportFile(), 'text/html');
    else {
      var sheets = await reportCanvas();
      if (XO.fmt === 'png') {
        var c = sheets.whole(),
          bl = await new Promise<Blob | null>(function (ok) {
            c.toBlob(ok, 'image/png');
          });
        if (bl) dl(fname('png'), bl);
        else toast('Báo cáo quá dài cho một ảnh. Hãy xuất PDF.');
      } else {
        dl(fname('pdf'), pdfFromSheets(sheets).blob);
        toast('Đã xuất PDF · ' + sheets.pages + ' trang');
      }
    }
  } catch (e) {
    toast(
      XO.fmt === 'xlsx'
        ? 'Không xuất được Excel'
        : 'Không tạo được tệp. Hãy thử lại, hoặc xuất HTML rồi in từ trình duyệt.',
    );
  }
  b.disabled = false;
  t.textContent = old;
}

export { fname, doExport };
