// Dates of the report templates (src/workspace/export). Pure, no DOM. Compiled for tests/report-timeline.mjs.
import { resultRows, type TrialResults } from './result-fields.js';
import { todayLocal } from './task-status.js';
import { isPresent, trialProgress } from './trial-progress.js';
import type { ISODate, Sample } from './workspace-types.js';

type Range = { from: ISODate; to: ISODate } | null;
export interface StepDates {
  /** When the step was carried out: the dates of its samples. */
  run: Range;
  /** The day the last trial was ticked, once every trial is. Null when a tick has no time (old data). */
  finished: ISODate | null;
  done: number;
  total: number;
}

export function range(dates: (ISODate | undefined | null)[]): Range {
  const list = dates.filter((d): d is ISODate => !!d).sort();
  return list.length ? { from: list[0]!, to: list[list.length - 1]! } : null;
}

/** An old done mark is 1, not a time. */
export const dayOf = (mark: unknown): ISODate | null =>
  typeof mark === 'number' && mark > 1e12 ? todayLocal(new Date(mark)) : null;

/** Dates of step `index` over the samples of one procedure. */
export function stepDates(samples: Pick<Sample, 'date' | 'steps'>[], index: number): StepDates {
  const trials = samples.flatMap((s) => {
    const trial = s.steps[index];
    return trial && isPresent(trial) ? [{ s, trial }] : [];
  });
  const { done, total } = trialProgress(samples, { step: index });
  const ticks = trials.map((t) => dayOf(t.trial.done));
  return {
    run: range(trials.map((t) => t.trial.date || t.s.date)),
    finished: total > 0 && ticks.every(Boolean) ? range(ticks)!.to : null,
    done,
    total,
  };
}

/** First and last day a result came in: trials that hold a result, and the measurements. */
export function resultDates(
  samples: Pick<Sample, 'date' | 'steps'>[],
  measured: (ISODate | undefined)[],
): Range {
  const trials = samples.flatMap((s) =>
    s.steps
      .filter(
        (t) =>
          isPresent(t) &&
          (resultRows(t.res as TrialResults).length || Object.keys(t.values || {}).length),
      )
      .map((t) => dayOf(t.done) ?? (t.date || s.date)),
  );
  return range([...trials, ...measured]);
}
