// The one place that decides which trials count and how many are done (D-62, D-66).
// A sample keeps one trial per procedure step; a trial with `skip` means the sample is not at that step,
// so it is never counted, listed as next, or marked done. Every progress number on screen calls this.
// Compiled for unit tests (tests/trial-progress.mjs) and bundled into the app. No DOM.

export interface TrialLike {
  done?: unknown;
  skip?: unknown;
}
export interface SampleLike {
  processId?: string;
  steps?: (TrialLike | null | undefined)[];
}
export interface Progress {
  done: number;
  total: number;
}
/** Which trials to count. No field means every procedure, or every step. */
export interface TrialScope {
  processId?: string;
  step?: number;
}

/** True when the sample is at this step. */
export function isPresent(trial: TrialLike | null | undefined): boolean {
  return !!trial && !trial.skip;
}

/** Trials present in the scope, with the sample each belongs to and its step index. */
export function presentTrials<S extends SampleLike>(
  samples: S[],
  scope: TrialScope = {},
): { sample: S; trial: TrialLike; index: number }[] {
  const out: { sample: S; trial: TrialLike; index: number }[] = [];
  for (const sample of samples) {
    if (scope.processId !== undefined && sample.processId !== scope.processId) continue;
    const steps = sample.steps || [];
    const from = scope.step === undefined ? 0 : scope.step,
      to = scope.step === undefined ? steps.length : scope.step + 1;
    for (let index = from; index < to; index++) {
      const trial = steps[index];
      if (trial && isPresent(trial)) out.push({ sample, trial, index });
    }
  }
  return out;
}

/** Done and total trials in the scope. */
export function trialProgress(samples: SampleLike[], scope: TrialScope = {}): Progress {
  const list = presentTrials(samples, scope);
  return { done: list.filter((x) => x.trial.done).length, total: list.length };
}

/** Index of the first present trial not done yet, or -1. */
export function nextOpenStep(sample: SampleLike): number {
  return (sample.steps || []).findIndex((t) => !!t && isPresent(t) && !t.done);
}

/** When a trial was last recorded: its last edit or its done mark, ms since epoch. 0 when unknown. */
export function recordedAt(trial: TrialLike & { upd?: unknown }): number {
  // An old done mark may be 1, not a time.
  const done = typeof trial.done === 'number' && trial.done > 1e12 ? trial.done : 0;
  return Math.max(typeof trial.upd === 'number' ? trial.upd : 0, done);
}

/** The sample recorded last among those with a step still open. A tie keeps the first in order. */
export function latestOpenSample<S extends SampleLike>(
  samples: S[],
): { sample: S; at: number } | null {
  let best: { sample: S; at: number } | null = null;
  for (const sample of samples) {
    if (nextOpenStep(sample) < 0) continue;
    const at = Math.max(0, ...presentTrials([sample]).map((x) => recordedAt(x.trial)));
    if (!best || at > best.at) best = { sample, at };
  }
  return best;
}
