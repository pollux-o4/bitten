import { describe, expect, it } from 'vitest';
import { deviceSpecific } from './device-neutral.ts';

describe('cfg_001 기기 중립', () => {
  it('cfg_001_forbids_proc_in_product: /proc 파일 읽기는 걸리고, 표시한 하니스 줄은 통과', () => {
    expect(deviceSpecific("readFileSync('/proc/meminfo')")).toBe(true);
    expect(deviceSpecific("readFileSync('/proc/meminfo') // cfg-001-ok: 하니스")).toBe(false);
    expect(deviceSpecific("const dir = 'models/checkpoints'")).toBe(false);
  });
});
