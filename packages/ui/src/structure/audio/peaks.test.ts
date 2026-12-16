import { describe, expect, it } from 'vitest';
import { clock, peaksOf } from './peaks';

describe('GAL-001 7 재생기 파형', () => {
  it('gal_001_audio_peaks_are_bucket_max_normalized', () => {
    const ch = Float32Array.from([0, 0.1, -0.5, 0.2, 0.05, -0.25, 0, 0]);
    expect(peaksOf([ch], 4).map((p) => Math.round(p * 100) / 100)).toEqual([0.2, 1, 0.5, 0]);
  });
  it('gal_001_audio_peaks_take_loudest_channel_and_silence_is_flat', () => {
    expect(peaksOf([Float32Array.from([0.1, 0.1]), Float32Array.from([-0.4, 0.2])], 2)).toEqual([1, 0.5]);
    expect(peaksOf([new Float32Array(10)], 3)).toEqual([0, 0, 0]);
    expect(peaksOf([], 3)).toEqual([0, 0, 0]);
  });
  it('gal_001_audio_clock_format', () => {
    expect([clock(7.9), clock(62), clock(3723), clock(Number.NaN)]).toEqual(['0:07', '1:02', '1:02:03', '0:00']);
  });
});
