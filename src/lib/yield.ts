/** Reaction or extraction yield, η = m₁ / m₀ × 100. `yAuto` marks a value the app wrote, so it may rewrite it. */
import type { TrialResults } from './result-fields.js';

const FACTOR: Record<string, number> = {
  kg: 1000,
  g: 1,
  mg: 1e-3,
  µg: 1e-6,
  L: 1000,
  mL: 1,
  µL: 1e-3,
};

function num(v: unknown): number | null {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
const unit = (u?: string) => u || 'g';
const isVolume = (u?: string) => unit(u).endsWith('L');

export function calcYield(res: TrialResults): number | null {
  const a = num(res.m0?.v),
    b = num(res.m1?.v);
  if (a == null || b == null || !a) return null;
  const fa = FACTOR[unit(res.m0?.u)],
    fb = FACTOR[unit(res.m1?.u)];
  if (!fa || !fb || isVolume(res.m0?.u) !== isVolume(res.m1?.u)) return null;
  return ((b * fb) / (a * fa)) * 100;
}

export function yieldText(y: number): string {
  const s = y.toFixed(2).replace(/\.?0+$/, '') || '0';
  return s === '-0' ? '0' : s;
}

/** Call after m₀ or m₁ changed. Does nothing until the trial has a yield row. */
export function autoYield(res: TrialResults): void {
  if (res.yield === undefined) return;
  const y = calcYield(res);
  if (y != null) {
    res.yield = yieldText(y);
    res.yAuto = true;
  } else if (res.yAuto) {
    res.yield = '';
    delete res.yAuto;
  }
}

/** One sentence when the numbers look wrong, else an empty string. */
export function yieldWarning(res: TrialResults): string {
  const y = calcYield(res);
  if (
    y == null &&
    num(res.m0?.v) &&
    num(res.m1?.v) != null &&
    isVolume(res.m0?.u) !== isVolume(res.m1?.u)
  )
    return 'm₀ và m₁ phải cùng loại đơn vị (khối lượng hoặc thể tích).';
  const value = y ?? num(res.yield);
  if (value == null) return '';
  if (value > 100)
    return res.ytype === 'extract'
      ? 'η lớn hơn 100%: m₁ lớn hơn m₀. Kiểm tra lại số liệu và đơn vị.'
      : 'η lớn hơn 100%. Kiểm tra m₀: với phản ứng tổng hợp, m₀ phải là khối lượng lý thuyết của sản phẩm, không phải khối lượng chất đầu. Sản phẩm còn ẩm hoặc lẫn tạp cũng làm m₁ cao.';
  return value <= 0 ? 'η phải lớn hơn 0. Kiểm tra m₁ và m₀.' : '';
}
