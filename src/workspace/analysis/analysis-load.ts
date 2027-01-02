/** Reads the spectrum of a stored file, for the result page and the report. Kept in memory only. */
import { fileUrl } from './analysis';
import { MAX_SPECTRUM_BYTES, parseSpectrum, type Spec } from './analysis-spectrum';

const cache = new Map<string, Spec>();

/** Axis names of a measurement, and whether x runs from high to low. */
export const LABELS: Record<string, [string, string, boolean]> = {
  XRD: ['2θ (°)', 'Cường độ (counts)', false],
  FTIR: ['Số sóng (cm⁻¹)', 'Cường độ', true],
  Raman: ['Raman shift (cm⁻¹)', 'Cường độ', false],
  'UV-Vis': ['Bước sóng (nm)', 'Độ hấp thụ', false],
  TGA: ['Nhiệt độ (°C)', 'Khối lượng (%)', false],
};

export async function load(fileId: string, name: string): Promise<Spec> {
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

/** What is already read, without waiting. */
export const loaded = (fileId: string) => cache.get(fileId);
