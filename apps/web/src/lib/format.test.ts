import { describe, expect, it } from 'vitest';
import { ago, gpuName, ratioOf } from './format';

describe('format', () => {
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
