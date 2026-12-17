import { describe, expect, it } from 'vitest';
import { buildTuningComparison } from './tuning-compare.ts';

describe('tuning-compare', () => {
  it('gal_tuning_compare_save_extracts_diffs_and_winner', () => {
    const result = buildTuningComparison(
      [
        { id: 'run-a', params: { steps: 20, cfg: 7, sampler: 'euler' } },
        { id: 'run-b', params: { steps: 30, cfg: 7, sampler: 'dpmpp_2m' } },
      ],
      'run-b',
    );

    expect(result.snapshotIds).toEqual(['run-a', 'run-b']);
    expect(result.winnerId).toBe('run-b');
    expect(result.diffs).toEqual([
      { key: 'sampler', values: { 'run-a': 'euler', 'run-b': 'dpmpp_2m' } },
      { key: 'steps', values: { 'run-a': 20, 'run-b': 30 } },
    ]);
  });

  it('gal_tuning_compare_save_handles_empty_and_invalid_winner', () => {
    expect(buildTuningComparison([])).toEqual({
      snapshotIds: [],
      diffs: [],
      winnerId: null,
    });

    const result = buildTuningComparison(
      [
        { id: 'run-1', params: { seed: 1 } },
        { id: 'run-2', params: { seed: 2 } },
      ],
      'non-existent',
    );
    expect(result.winnerId).toBeNull();
  });
});
