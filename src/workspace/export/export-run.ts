import { codeOf, findP } from '../core/tree';
import { RP_CSS, XO } from './report';
import { $ } from '../core/util';
import { toast } from '../core/feedback';
import { exportXlsx } from './zip-xlsx';
import { dl } from './export-io';
/** Report canvas plus the y offsets (CSS px) where a PDF page may break. */
type PageCanvas = HTMLCanvasElement & { brk?: number[] };
function fname(ext: string) {
  var p = findP(XO.pid)!;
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
/* -- render report to canvas via SVG foreignObject -- */
function reportCanvas(cb: (c: PageCanvas | null, err?: unknown) => void) {
  var src = $('paper'),
    W = 794,
    clone = src.cloneNode(true);
  clone.style.cssText = 'width:794px;max-width:none;box-shadow:none;border-radius:0;margin:0';
  var hold = document.createElement('div');
  hold.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px';
  hold.appendChild(clone);
  document.body.appendChild(hold);
  var H = Math.ceil(clone.getBoundingClientRect().height),
    top0 = clone.getBoundingClientRect().top,
    brk: number[] = [];
  clone.querySelectorAll('.rp-tb tr,.rp-c,.rp-bars div,.rp-k,.rp-h,h2').forEach(function (
    e: Element,
  ) {
    var r = e.getBoundingClientRect();
    brk.push(Math.round((e.tagName === 'H2' ? r.top : r.bottom) - top0));
  });
  clone.querySelectorAll('svg').forEach(function (s: SVGElement) {
    s.setAttribute('width', '100%');
    s.removeAttribute('height');
  });
  var xml = new XMLSerializer().serializeToString(clone);
  hold.remove();
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    W +
    '" height="' +
    H +
    '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' +
    RP_CSS +
    '</style>' +
    xml +
    '</div></foreignObject></svg>';
  var img = new Image();
  img.onload = function () {
    var sc = 2,
      c: PageCanvas = document.createElement('canvas');
    c.width = W * sc;
    c.height = H * sc;
    var x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.scale(sc, sc);
    x.drawImage(img, 0, 0);
    try {
      c.toDataURL();
      c.brk = brk;
      cb(c);
    } catch (e) {
      cb(null, e);
    }
  };
  img.onerror = function (e) {
    cb(null, e);
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function b64bin(d: string) {
  var s = atob(d.split(',')[1]),
    u = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function pdfFromCanvas(c: PageCanvas) {
  var pw = 595.28,
    ph = 841.89,
    pxPage = Math.floor((c.width * ph) / pw),
    pages = [],
    enc = new TextEncoder();
  var brk = (c.brk || []).map(function (v) {
      return v * 2;
    }),
    y = 0;
  while (y < c.height) {
    var lim = y + pxPage,
      end = lim;
    if (lim < c.height) {
      var best = 0;
      brk.forEach(function (v) {
        if (v <= lim && v > y + pxPage * 0.4 && v > best) best = v;
      });
      if (best) end = best;
    } else end = c.height;
    var h = end - y,
      pc = document.createElement('canvas');
    pc.width = c.width;
    pc.height = pxPage;
    var x = pc.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, pc.width, pc.height);
    x.drawImage(c, 0, y, c.width, h, 0, 0, c.width, h);
    pages.push(b64bin(pc.toDataURL('image/jpeg', 0.9)));
    y = end;
  }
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
  var chunks: Uint8Array<ArrayBuffer>[] = [],
    off = 0,
    xref: number[] = [];
  function add(s: string | Uint8Array<ArrayBuffer>) {
    var b = typeof s === 'string' ? enc.encode(s) : s;
    chunks.push(b);
    off += b.length;
  }
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  var put = function (id: number, body: string | (string | Uint8Array<ArrayBuffer>)[]) {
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
        c.width +
        ' /Height ' +
        pxPage +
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
function doExport() {
  var b = $('xbtn');
  if (!XO.pid) return;
  b.disabled = true;
  var old = b.innerHTML;
  b.innerHTML = 'Đang tạo tệp…';
  var done = function (m?: string) {
    b.disabled = false;
    b.innerHTML = old;
    if (m) toast(m);
  };
  if (XO.fmt === 'xlsx') {
    exportXlsx().then(
      function () {
        done();
      },
      function () {
        done('Không xuất được Excel');
      },
    );
    return;
  }
  reportCanvas(function (c, err) {
    if (!c) {
      done(
        'Trình duyệt chặn kết xuất ảnh. Hãy dùng Chrome hoặc Edge, hoặc in trang (Ctrl+P → Lưu PDF).',
      );
      return;
    }
    if (XO.fmt === 'png') {
      c.toBlob(function (bl) {
        if (bl) dl(fname('png'), bl);
        done();
      }, 'image/png');
    } else {
      var r = pdfFromCanvas(c);
      dl(fname('pdf'), r.blob);
      done('Đã xuất PDF · ' + r.pages + ' trang');
    }
  });
}

export { fname, doExport };
