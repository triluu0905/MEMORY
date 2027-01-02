import { codeOf, findP } from '../core/tree';
import { RP_CSS, XO, spectraReady } from './report';
import { $ } from '../core/util';
import { toast } from '../core/feedback';
import { exportXlsx } from './zip-xlsx';
import { dl } from './export-io';
import { printReport } from './export-print';
import { headerReady } from './report-header';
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
/** The type roles as the report has them (its text size is fixed), for the PNG: its SVG is a separate document and does not see the page's tokens. */
function roleCss() {
  var page = getComputedStyle($('paper'));
  return (
    '.paper{' +
    ['caption', 'body', 'strong', 'title', 'display']
      .map((r) => '--t-' + r + ':' + page.getPropertyValue('--t-' + r))
      .join(';') +
    '}'
  );
}
/* -- render report to canvas via SVG foreignObject -- */
/** An SVG picture loads nothing from the server, so the photos go in as data. One that fails keeps its caption. */
async function inlineImages(root: HTMLElement) {
  await Promise.all(
    Array.from(root.querySelectorAll('img'), async (img) => {
      if (img.src.startsWith('data:')) return;
      try {
        const res = await fetch(img.src);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        img.src = await new Promise<string>((ok, no) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result));
          r.onerror = () => no(r.error);
          r.readAsDataURL(blob);
        });
        await img.decode();
      } catch {
        img.remove();
      }
    }),
  );
}
async function reportCanvas(cb: (c: HTMLCanvasElement | null, err?: unknown) => void) {
  var src = $('paper'),
    W = 794,
    clone = src.cloneNode(true);
  clone.style.cssText = 'width:794px;max-width:none;box-shadow:none;border-radius:0;margin:0';
  var hold = document.createElement('div');
  hold.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px';
  hold.appendChild(clone);
  document.body.appendChild(hold);
  await inlineImages(hold);
  var H = Math.ceil(clone.getBoundingClientRect().height);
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
    roleCss() +
    RP_CSS +
    '</style>' +
    xml +
    '</div></foreignObject></svg>';
  var img = new Image();
  img.onload = function () {
    var sc = 2,
      c: HTMLCanvasElement = document.createElement('canvas');
    c.width = W * sc;
    c.height = H * sc;
    var x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.scale(sc, sc);
    x.drawImage(img, 0, 0);
    try {
      c.toDataURL();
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
async function doExport() {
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
  await headerReady();
  await spectraReady();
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
  if (XO.fmt === 'pdf') {
    printReport($('paper'), fname('pdf').replace(/\.pdf$/, '')).then(
      function () {
        done();
      },
      function () {
        done('Không mở được hộp thoại in');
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
    c.toBlob(function (bl) {
      if (bl) dl(fname('png'), bl);
      done();
    }, 'image/png');
  });
}

export { fname, doExport };
