import { describe, expect, it } from 'vitest';
import { ago, bytes, gpuName, progressText, ratioOf } from './format';

describe('format', () => {
  it('host_003 bytes는 GB(2^30 단위) 한 자리, 1GB 미만은 MB', () => {
    expect(bytes(12.3 * 2 ** 30)).toBe('12.3GB');
    expect(bytes(450 * 2 ** 20)).toBe('450MB');
    expect(bytes(0)).toBe('0MB');
  });
  it('host_001 gpuName은 장치 문자열에서 GPU 이름만 남긴다', () => {
    expect(gpuName('cuda:0 AMD Radeon RX 9060 XT : native')).toBe('Radeon RX 9060 XT');
    expect(gpuName('cuda:0 NVIDIA GeForce RTX 4060 : cudaMallocAsync')).toBe('RTX 4060');
    expect(gpuName()).toBe('');
  });
  it('ratioOf·ago', () => {
    expect(ratioOf('16:9')).toBeCloseTo(16 / 9);
    expect(ago(0, 30_000)).toBe('방금');
    expect(ago(0, 7_200_000)).toBe('2시간 전');
  });
});

describe('JOB-002 진행 문구', () => {
  it('job_002_progress_text_shows_steps_eta_and_engine', () => {
    const base = { status: 'running', engine: 'amd' } as const;
    expect(progressText({ ...base, step: 3, steps: 8, eta: 4 }, 'AMD')).toBe('3/8단계 · 약 4초 · AMD');
    expect(progressText({ ...base, step: 8, steps: 8, eta: 0 }, 'AMD')).toBe('8/8단계 · 곧 끝나요 · AMD');
    expect(progressText({ ...base, eta: 75 }, 'AMD')).toBe('약 1분 15초 · AMD');
    expect(progressText({ ...base, status: 'queued' }, 'NVIDIA')).toBe('NVIDIA 대기열');
  });
});
