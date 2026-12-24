import { $ } from '../core/util';
import RP_CSS from '../../styles/report.css?raw';
import { LABELS, loadSpec } from '../analysis/analysis-mount';
import { findPeaks, plotSvg } from '../analysis/analysis-spectrum';
import { xList } from './report';
import { reportHTML, reportNo } from './report-html';
import litLatin from '../../../assets/fonts/literata-latin-wght-normal.woff2?url';
import litViet from '../../../assets/fonts/literata-vietnamese-wght-normal.woff2?url';
import litLatinI from '../../../assets/fonts/literata-latin-wght-italic.woff2?url';
import litVietI from '../../../assets/fonts/literata-vietnamese-wght-italic.woff2?url';
import monoLatin from '../../../assets/fonts/ibm-plex-mono-latin-400-normal.woff2?url';
import monoViet from '../../../assets/fonts/ibm-plex-mono-vietnamese-400-normal.woff2?url';
import monoLatinM from '../../../assets/fonts/ibm-plex-mono-latin-500-normal.woff2?url';
import monoVietM from '../../../assets/fonts/ibm-plex-mono-vietnamese-500-normal.woff2?url';
/* ---------- REPORT PAGES: paints the preview and cuts it into A4 sheets ---------- */

/** A4 at 96 dpi. The preview and the exported file use the same sheets, so what you see is what you get. */
var PAGE_W = 794,
  PAGE_H = 1123,
  TOP = 60,
  BOTTOM = 68;

var VIET =
  'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';
var LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
/** One Latin and one Vietnamese letter, so both halves of each font load. */
var SAMPLE = 'a' + String.fromCharCode(0x1ea1);
var FONTS: [string, string, string, string, string][] = [
  ['Report Serif', 'normal', '200 900', LATIN, litLatin],
  ['Report Serif', 'normal', '200 900', VIET, litViet],
  ['Report Serif', 'italic', '200 900', LATIN, litLatinI],
  ['Report Serif', 'italic', '200 900', VIET, litVietI],
  ['Report Mono', 'normal', '400', LATIN, monoLatin],
  ['Report Mono', 'normal', '400', VIET, monoViet],
  ['Report Mono', 'normal', '500 700', LATIN, monoLatinM],
  ['Report Mono', 'normal', '500 700', VIET, monoVietM],
];
function fontCss(urls: string[]): string {
  return FONTS.map(function (f, i) {
    return (
      '@font-face{font-family:"' +
      f[0] +
      '";font-style:' +
      f[1] +
      ';font-weight:' +
      f[2] +
      ';src:url(' +
      urls[i] +
      ') format("woff2");unicode-range:' +
      f[3] +
      '}'
    );
  }).join('');
}
async function dataUrl(url: string): Promise<string> {
  var r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('fetch ' + r.status);
  var b = await r.blob();
  return new Promise(function (ok, no) {
    var f = new FileReader();
    f.onload = function () {
      ok(String(f.result));
    };
    f.onerror = no;
    f.readAsDataURL(b);
  });
}
/** Report styles with the fonts inside, for a file that must stand alone. */
async function standaloneCss(): Promise<string> {
  var urls = await Promise.all(
    FONTS.map(function (f) {
      return dataUrl(f[4]);
    }),
  );
  return fontCss(urls) + RP_CSS;
}
/** Files behind the login do not load inside an exported document, so every picture is copied into it. */
async function inlineImages(root: Element): Promise<void> {
  await Promise.all(
    Array.from(root.querySelectorAll('img')).map(async function (im) {
      try {
        if (!im.src.startsWith('data:')) im.src = await dataUrl(im.src);
      } catch (e) {
        im.remove(); // the caption below still names the file
      }
    }),
  );
}

/** Moves blocks that would cross the end of a sheet to the next one. Long tables and entries split between rows. */
function paginate(paper: HTMLElement): number {
  paper.querySelectorAll('.rp-sp,.rp-pf').forEach(function (e) {
    e.remove();
  });
  paper.style.zoom = '1';
  paper.style.height = 'auto';
  var zero = paper.getBoundingClientRect().top;
  var box = function (e: Element) {
    var r = e.getBoundingClientRect();
    return { t: r.top - zero, b: r.bottom - zero };
  };
  function push(e: Element, to: number): void {
    var row = e.tagName === 'TR',
      gap = document.createElement(row ? 'tr' : 'div');
    gap.className = 'rp-sp';
    if (row) gap.innerHTML = '<td colspan="99"></td>';
    e.before(gap);
    var pad = (row ? gap.firstChild : gap) as HTMLElement,
      h = Math.max(0, to - box(e).t);
    pad.style.height = h + 'px';
    pad.style.height = Math.max(0, h + to - box(e).t) + 'px'; // margins collapse, so measure once more
    if (row) {
      var head = e.closest('table')!.querySelector('thead tr')!.cloneNode(true) as Element;
      head.classList.add('rp-sp', 'rp-again');
      e.before(head);
    }
  }
  /** Headings go with the block they introduce, also when that block is nested. */
  function lead(e: Element): Element {
    for (;;) {
      var prev = e.previousElementSibling;
      if (prev && prev.matches('h2,h3,.rp-eh,thead,.rp-an>dl')) e = prev;
      else if (!prev && e.parentElement !== paper) e = e.parentElement!;
      else return e;
    }
  }
  function walk(parent: Element): void {
    Array.from(parent.children).forEach(function (e) {
      var r = box(e);
      if (r.b <= r.t) return;
      var page = Math.floor(r.t / PAGE_H),
        start = page * PAGE_H + TOP,
        end = (page + 1) * PAGE_H - BOTTOM;
      if (page && r.t < start - 1) {
        push(e, start);
        return walk1(e);
      }
      if (r.b <= end) return;
      var splits = e.matches('table,tbody,.rp-en,.rp-an,.rp-obs,.rp-tx,.rp-note,.rp-imgs');
      // A table or entry with room for a few lines starts here and continues on the next sheet.
      if (splits && (r.b - r.t > PAGE_H - TOP - BOTTOM || end - r.t > 260)) return walk(e);
      var first = lead(e);
      if (box(first).t > start + 1) push(first, start + PAGE_H);
      walk1(e);
    });
  }
  /** After a block moved: split it if it is still taller than its new sheet. */
  function walk1(e: Element): void {
    var r = box(e);
    if (r.b > (Math.floor(r.t / PAGE_H) + 1) * PAGE_H - BOTTOM && e.children.length) walk(e);
  }
  walk(paper);
  var last = paper.lastElementChild,
    n = Math.max(1, Math.ceil((last ? box(last).b : 0) / PAGE_H));
  paper.style.height = n * PAGE_H + 'px';
  for (var i = 0; i < n; i++)
    paper.insertAdjacentHTML(
      'beforeend',
      '<div class="rp-pf" style="top:' +
        ((i + 1) * PAGE_H - 44) +
        'px"><span>MEMORY · ' +
        reportNo(xList()[0]) +
        '</span><span>Trang ' +
        (i + 1) +
        ' / ' +
        n +
        '</span></div>',
    );
  return n;
}
var pages = 1,
  real = false;
/** Names the sheet in view and keeps the page buttons in step with it. */
function where(): void {
  var paper = $('paper') as HTMLElement | null;
  if (!paper || !paper.offsetParent) return;
  var host = paper.parentElement!,
    at = Math.min(
      pages,
      Math.max(1, Math.floor((host.scrollTop + host.clientHeight / 2) / sheet()) + 1),
    );
  if (host.scrollHeight <= host.clientHeight + 1) at = 0; // the whole report is on screen, as on a phone
  $('xinfo').textContent = at ? 'Trang ' + at + ' / ' + pages : pages + ' trang A4';
  document.querySelectorAll<HTMLButtonElement>('[data-act="xpage"]').forEach(function (b) {
    b.hidden = !at || pages < 2;
    b.setAttribute('aria-disabled', String(b.dataset.k === '1' ? at === pages : at === 1));
  });
}
/** Height of one sheet at the current zoom. */
function sheet(): number {
  return PAGE_H * (parseFloat(($('paper') as HTMLElement).style.zoom) || 1);
}
function turn(by: number): void {
  var host = $('xscroll') as HTMLElement,
    h = sheet(),
    now = Math.floor((host.scrollTop + host.clientHeight / 2) / h),
    to = Math.min(pages - 1, Math.max(0, now + by));
  host.scrollTo({
    top: to * h,
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
  });
}
/** Switches between the whole sheet and its real size, for reading on a narrow screen. */
function toggleZoom(): void {
  real = !real;
  fit();
}
/** Shrinks the sheet to the space beside the options, never above its real size. */
function fit(): void {
  var paper = $('paper') as HTMLElement | null;
  if (!paper) return;
  var host = paper.parentElement!,
    cs = getComputedStyle(host),
    room = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (!room) return;
  paper.style.zoom = String(real ? 1 : Math.min(1, room / PAGE_W));
  var z = $('xzoom');
  z.hidden = room >= PAGE_W;
  z.setAttribute('aria-pressed', String(real));
  host.onscroll = where;
  where();
}

async function spectra(paper: HTMLElement): Promise<void> {
  await Promise.all(
    Array.from(paper.querySelectorAll<HTMLElement>('[data-spec]')).map(async function (host) {
      try {
        var spec = await loadSpec(host.dataset.spec!, host.dataset.name!),
          l = LABELS[host.dataset.type!] || ['x', 'Cường độ', false];
        host.innerHTML = plotSvg([{ name: host.dataset.name!, color: '#24497A', spec: spec }], {
          xLabel: l[0],
          yLabel: l[1],
          reverseX: l[2],
          normalize: false,
          // FTIR bands are dips in transmittance; findPeaks reads maxima, so its labels would be wrong here.
          peaks: host.dataset.type === 'FTIR' ? [] : findPeaks(spec),
          width: 760,
          height: 250,
        });
      } catch (e) {
        host.innerHTML = '<p class="rp-none">Không vẽ được phổ từ tệp này.</p>';
      }
    }),
  );
}

var ticket = 0;
var painting: Promise<void> = Promise.resolve();
/** Rebuilds the preview. Export waits for `painted()`, so a file is never made from a half-drawn report. */
function paint(): void {
  var paper = $('paper') as HTMLElement | null;
  if (!paper) return;
  var mine = ++ticket,
    cut = function () {
      if (mine !== ticket || !paper.isConnected || !xList().length) return;
      pages = paginate(paper);
      fit();
    };
  paper.innerHTML = reportHTML();
  painting = (async function () {
    await Promise.all([
      document.fonts.load('400 12px "Report Serif"', SAMPLE),
      document.fonts.load('italic 400 12px "Report Serif"', SAMPLE),
      document.fonts.load('400 12px "Report Mono"', SAMPLE),
      document.fonts.load('500 12px "Report Mono"', SAMPLE),
    ]).catch(function () {}); // system fonts are the fallback
    cut();
    if (paper.querySelector('[data-spec]')) {
      await spectra(paper);
      cut();
    }
  })();
}
function painted(): Promise<void> {
  return painting;
}
var rz: ReturnType<typeof setTimeout> | undefined;
addEventListener('resize', function () {
  clearTimeout(rz);
  rz = setTimeout(fit, 100);
});

document.head.insertAdjacentHTML(
  'beforeend',
  '<style>' +
    fontCss(
      FONTS.map(function (f) {
        return f[4];
      }),
    ) +
    RP_CSS +
    '</style>',
);

export { PAGE_W, PAGE_H, paint, turn, toggleZoom, painted, standaloneCss, inlineImages };
