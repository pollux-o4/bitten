import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('cfg_001 CI', () => {
  it('cfg_001_ci_three_os: CI가 ubuntu·windows·macos에서 단위 테스트를 돌린다', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    for (const os of ['ubuntu-latest', 'windows-latest', 'macos-latest']) expect(ci).toContain(os);
    expect(ci).toMatch(/runs-on: \$\{\{ matrix\.os \}\}[\s\S]*pnpm test/);
  });
  it('cfg_001_lf_checkout: 모든 텍스트를 LF로 체크아웃해 OS마다 같은 바이트를 비교한다', () => {
    expect(readFileSync('.gitattributes', 'utf8')).toMatch(/^\* text=auto eol=lf$/m);
  });
});
