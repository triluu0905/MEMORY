/** Spectrum panel of one analysis result. Reads the original file in the browser; nothing derived is stored. */
import { fixed } from '../../ui/number';
import { iconSvg } from '../../ui/icon';
import { btnClass } from '../../ui/button';
import { route } from '../core/route';
import { esc } from '../core/util';
import { entries, findAnalysis, fileUrl, typeLabel } from './analysis';
import { AS } from './analysis-view';
import { fillTypes, loadTypes } from './analysis-types';
import {
  MAX_SPECTRUM_BYTES,
  SERIES_COLORS,
  SPECTRUM_FILE,
  findPeaks,
  parseSpectrum,
  peaksCsv,
  plotSvg,
  type Peak,
  type Series,
  type Spec,
} from './analysis-spectrum';
import { svgPng } from '../calc/chart';
import { dl } from '../export/export-io';

const cache = new Map<string, Spec>();
let ticket = 0;
let last: { svg: string; peaks: Peak[]; xLabel: string; yLabel: string; name: string } | null =
  null;

const LABELS: Record<string, [string, string, boolean]> = {
  XRD: ['2θ (°)', 'Cường độ (counts)', false],
  FTIR: ['Số sóng (cm⁻¹)', 'Cường độ', true],
  Raman: ['Raman shift (cm⁻¹)', 'Cường độ', false],
  'UV-Vis': ['Bước sóng (nm)', 'Độ hấp thụ', false],
  TGA: ['Nhiệt độ (°C)', 'Khối lượng (%)', false],
};

async function load(fileId: string, name: string): Promise<Spec> {
  const hit = cache.get(fileId);
  if (hit) return hit;
  const res = await fetch(fileUrl(fileId), { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Không tải được tệp');
  const size = Number(res.headers.get('content-length') || 0);
  if (size > MAX_SPECTRUM_BYTES) throw new Error('Tệp quá lớn để vẽ phổ. Vẫn có thể tải xuống.');
  const text = await res.text();
  if (text.length > MAX_SPECTRUM_BYTES)
    throw new Error('Tệp quá lớn để vẽ phổ. Vẫn có thể tải xuống.');
  const spec = parseSpectrum(name, text);
  cache.set(fileId, spec);
  return spec;
}

/** Files of other results with the same type, offered for comparison. */
function candidates(
  selfId: string,
  type: string,
): Array<{ id: string; name: string; label: string }> {
  const out: Array<{ id: string; name: string; label: string }> = [];
  entries().forEach((e) => {
    if (e.a.id === selfId || e.a.type !== type) return;
    (e.a.files || []).forEach((f) => {
      if (SPECTRUM_FILE.test(f.name) && out.length < 8)
        out.push({ id: f.id, name: f.name, label: (e.a.title || 'Chưa đặt tên') + ' · ' + f.name });
    });
  });
  return out;
}

export async function drawSpec(): Promise<void> {
  const host = document.getElementById('anSpecBody'),
    panel = document.getElementById('anSpec');
  const entry = findAnalysis(route.id);
  if (!host || !panel || !entry) return;
  const file = (entry.a.files || [])[AS.file];
  if (!file) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const mine = ++ticket;
  host.innerHTML = '<div class="hint">Đang đọc tệp…</div>';
  try {
    const main = await load(file.id, file.name);
    const extra: Series[] = [];
    for (const c of candidates(entry.a.id, entry.a.type).filter((c) => AS.overlay.includes(c.id))) {
      try {
        extra.push({ name: c.label, color: '', spec: await load(c.id, c.name) });
      } catch {
        /* a bad comparison file is skipped */
      }
    }
    if (mine !== ticket) return;
    const series: Series[] = [{ name: file.name, color: '', spec: main }, ...extra].map((s, i) => ({
      ...s,
      color: SERIES_COLORS[i % SERIES_COLORS.length],
    }));
    const [xLabel, yLabel, reverseX] = LABELS[entry.a.type] || ['x', 'Cường độ', false];
    const peaks = AS.peaks ? findPeaks(main) : [];
    const svg = plotSvg(series, {
      xLabel,
      yLabel,
      reverseX,
      normalize: AS.normalize || extra.length > 0,
      peaks,
    });
    last = { svg, peaks, xLabel, yLabel, name: file.name.replace(/\.[^.]+$/, '') };
    const cand = candidates(entry.a.id, entry.a.type);
    host.innerHTML =
      '<div class="an-tools"><label><input type="checkbox" data-an="norm" data-an-keep' +
      (AS.normalize ? ' checked' : '') +
      '> Chuẩn hóa cường độ</label>' +
      '<label><input type="checkbox" data-an="pk" data-an-keep' +
      (AS.peaks ? ' checked' : '') +
      '> Hiện đỉnh</label>' +
      '<button type="button" ' +
      btnClass(['sm']) +
      ' data-an="png" data-an-keep>' +
      iconSvg('down') +
      'Tải PNG</button>' +
      (peaks.length
        ? '<button type="button" ' +
          btnClass(['sm']) +
          ' data-an="peakCsv" data-an-keep>' +
          iconSvg('down') +
          'Tải đỉnh (CSV)</button>'
        : '') +
      '</div>' +
      '<div class="an-plot">' +
      svg +
      '</div>' +
      '<div class="an-legend">' +
      series
        .map((s) => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>')
        .join('') +
      '</div>' +
      (cand.length
        ? '<div class="an-cmp"><b>So sánh với ' +
          esc(typeLabel(entry.a)) +
          ' khác</b>' +
          cand
            .map(
              (c) =>
                '<label><input type="checkbox" data-an="ov" data-fid="' +
                esc(c.id) +
                '" data-an-keep' +
                (AS.overlay.includes(c.id) ? ' checked' : '') +
                '> ' +
                esc(c.label) +
                '</label>',
            )
            .join('') +
          '</div>'
        : '') +
      (peaks.length
        ? '<table class="an-peaks"><thead><tr><th>#</th><th>' +
          esc(xLabel) +
          '</th><th>Cường độ</th></tr></thead><tbody>' +
          peaks
            .map(
              (p, i) =>
                '<tr><td>' +
                (i + 1) +
                '</td><td>' +
                fixed(p.x, 2) +
                '</td><td>' +
                Math.round(p.y) +
                '</td></tr>',
            )
            .join('') +
          '</tbody></table>'
        : '');
  } catch (err) {
    if (mine === ticket)
      host.innerHTML =
        '<div class="hint">' +
        esc((err as Error).message || 'Không đọc được tệp này như phổ') +
        ' Tệp gốc vẫn tải xuống được.</div>';
  }
}

export function downloadPng(): void {
  if (last) svgPng(last.svg, last.name + '.png', 2);
}
export function downloadPeaks(): void {
  if (last && last.peaks.length)
    dl(last.name + '-peaks.csv', peaksCsv(last.peaks, last.xLabel, last.yLabel), 'text/csv');
}

/** Called after every render of the analysis view. */
export function mountAnalysis(): void {
  document.querySelectorAll<HTMLInputElement>('#view [data-an-keep]').forEach((el) => {
    el.disabled = false;
  });
  if (!route.id) return;
  void drawSpec();
  void loadTypes().then(() => {
    const list = document.querySelector<HTMLSelectElement>('#view select[data-an-f="type"]');
    const entry = findAnalysis(route.id);
    if (list && entry) fillTypes(list, entry.a.type);
  });
}
