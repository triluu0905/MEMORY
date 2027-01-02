// Numbers of the report templates (src/workspace/export). Pure, no DOM. Compiled for tests/report-stats.mjs.
import { resultRows, strictNumber, type TrialResults } from './result-fields.js';
import { isPresent } from './trial-progress.js';
import type { Sample } from './workspace-types.js';

export interface Stats {
  n: number;
  mean: number;
  /** Sample standard deviation (n - 1); null below two values. */
  sd: number | null;
  /** Relative standard deviation in percent; null without an SD or when the mean is 0. */
  rsd: number | null;
  min: number;
  max: number;
}

export function stats(values: number[]): Stats | null {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
  return {
    n,
    mean,
    sd,
    rsd: sd === null || mean === 0 ? null : (sd / Math.abs(mean)) * 100,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export interface ResultStats extends Stats {
  label: string;
  unit: string;
}

/** Statistics of each kind of result over the samples. A sample counts once, with its last recorded value, as the
 *  final yield does. Values in different units are never mixed; text that is not one number is left out. */
export function resultStats(samples: Pick<Sample, 'steps'>[]): ResultStats[] {
  const groups = new Map<string, { label: string; unit: string; values: number[] }>();
  for (const sample of samples) {
    const last = new Map<string, { label: string; unit: string; value: number }>();
    for (const step of sample.steps) {
      if (!isPresent(step)) continue;
      for (const { label, unit, value } of resultRows(step.res as TrialResults)) {
        const n = strictNumber(value.trim());
        if (n !== null) last.set(label, { label, unit, value: n });
      }
    }
    for (const { label, unit, value } of last.values()) {
      const key = label + '\n' + unit;
      const group = groups.get(key) ?? { label, unit, values: [] };
      group.values.push(value);
      groups.set(key, group);
    }
  }
  return [...groups.values()].map((g) => ({ label: g.label, unit: g.unit, ...stats(g.values)! }));
}
