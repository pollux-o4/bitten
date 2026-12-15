import { describe, expect, it } from 'vitest';
import { inlineStepOps } from './rules/e2e-steps.ts';

describe('test_001_e2e_steps', () => {
  it('test_001_e2e_steps_counts_inline_ops: 스텝이 맡은 조작의 직접 로케이터만 센다', () => {
    const spec = [
      "await page.getByLabel('워크플로 파일 고르기').setInputFiles(f);",
      "await page.getByRole('button', { name: /^이미지, 고정/ }).click();",
      "await page.getByRole('button', { name: '저장' }).click();",
      "await importGraph(page, 'a', g);",
      "await expect(page.getByLabel('워크플로 파일 고르기')).toBeAttached();",
    ].join('\n');
    expect(inlineStepOps(spec)).toBe(2);
  });
});
