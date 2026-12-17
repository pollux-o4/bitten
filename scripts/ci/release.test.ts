import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RELEASE_MATRIX, renderRelease, SIGNING_SECRETS } from './release.ts';

describe('DESK-002 3OS 릴리스 패키징 워크플로', () => {
  it('desk_002_release_matrix_3os_includes_all_targets', () => {
    const rendered = renderRelease();

    expect(RELEASE_MATRIX).toEqual([
      { os: 'windows-latest', target: 'x86_64-pc-windows-msvc' },
      { os: 'macos-latest', target: 'aarch64-apple-darwin' },
      { os: 'ubuntu-22.04', target: 'x86_64-unknown-linux-gnu' },
    ]);
    for (const { os, target } of RELEASE_MATRIX) {
      expect(rendered).toContain(`os: ${os}`);
      expect(rendered).toContain(`target: ${target}`);
    }
    expect(rendered).toContain('uses: tauri-apps/tauri-action@v0');
    expect(rendered).toContain('releaseDraft: true');
    expect(rendered).toContain('includeUpdaterJson: true');
    expect(rendered).toContain('contents: write');
    expect(rendered).toContain('workflow_dispatch:');
    expect(rendered).toContain('- "v*"');
  });

  it('desk_002_release_matrix_3os_uses_secrets_only', () => {
    const rendered = renderRelease();

    for (const key of ['GITHUB_TOKEN', ...SIGNING_SECRETS]) {
      const match = rendered.match(new RegExp(`^\\s+${key}:\\s*(.+)$`, 'm'));
      expect(match, `${key} env 항목이 있어야 합니다`).not.toBeNull();
      expect(match?.[1]).toBe(`"\${{ secrets.${key} }}"`);
    }
  });

  it('desk_002_release_matrix_3os_matches_generated_workflow', () => {
    const rendered = renderRelease();
    const generated = readFileSync('.github/workflows/release.yml', 'utf8');

    expect(generated, '`pnpm ci:render`로 다시 생성하세요').toBe(rendered);
  });
});
