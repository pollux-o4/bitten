import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('cfg_001 CI', () => {
  it('cfg_001_ci_three_os: CI가 ubuntu·windows·macos에서 단위 테스트를 돌린다', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    for (const os of ['ubuntu-latest', 'windows-latest', 'macos-latest']) expect(ci).toContain(os);
    expect(ci).toMatch(/runs-on: \$\{\{ matrix\.os \}\}[\s\S]*pnpm test/);
  });
});
