import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko, t } from './index';

function collectSourceFiles(dir: string, root: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectSourceFiles(full, root));
    } else if (/\.(vue|ts)$/.test(entry)) {
      const rel = relative(root, full).replace(/\\/g, '/');
      if (rel.includes('/copy/') || /\.(test|spec|stories)\.(ts|vue)$/.test(rel)) continue;
      results.push(full);
    }
  }
  return results;
}

describe('copy SSoT', () => {
  it('gal_001_interpolates_placeholders_and_plain_keys', () => {
    expect(t('gallery.title.default')).toBe('갤러리');
    expect(t('gallery.count.label', { count: 12 })).toBe('12장');
    expect(t('gallery.trash.retention', { days: 30 })).toBe('30일 지나면 자동 삭제');
    expect(t('gallery.select.count', { count: 3 })).toBe('3장 선택');
  });

  // UI-005 어조: 화면 문구는 명사형으로 끝낸다(번역체·서술 어미 없이). 묻는 확인 문구(물음표)만 예외.
  it('ui_005_copy_ends_without_sentence_endings', () => {
    // "필요"·"주요"는 명사·관형사라 뺀다.
    const ending = /((?<!필)(?<!주)요|니다|다|죠)[.!]?$|((?<!필)(?<!주)요|니다)[.!]?\s/;
    const bad = Object.entries(ko).filter(([, v]) => !v.trimEnd().endsWith('?') && ending.test(v.trimEnd()));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it('gal_001_enforces_three_part_key_format', () => {
    const keyPattern = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;
    for (const key of Object.keys(ko)) {
      expect(key).toMatch(keyPattern);
    }
  });

  it('ui_005_all_copy_keys_are_referenced_in_source', () => {
    const root = resolve(__dirname, '../../../..');
    const files = [
      ...collectSourceFiles(join(root, 'apps/web/src'), root),
      ...collectSourceFiles(join(root, 'packages/ui/src'), root),
    ];
    const combined = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    const unreferenced = Object.keys(ko).filter((key) => !combined.includes(key));
    expect(unreferenced).toEqual([]);
    // 사전을 직접 읽으면 화면 언어를 무시한다: 조회는 t·tKey로만.
    expect(files.filter((f) => /\bko\[/.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f))).toEqual([]);
  });

  // UI-012 3.2: 확인 창은 되돌릴 수 없는 일에만.
  it('ui_012_confirm_irreversible_only', () => {
    const bodies = Object.entries(ko).filter(([k]) => /confirm[A-Za-z]*Body$/i.test(k.split('.').pop() ?? ''));
    expect(bodies.length).toBeGreaterThan(0);
    expect(bodies.filter(([, v]) => !v.includes('되돌릴 수 없음')).map(([k]) => k)).toEqual([]);
  });

  // UI-012 3.3 래칫: 오류 문구 = 무슨 일 · 할 일. 고칠 때마다 상한을 내린다.
  it('ui_012_error_has_next_step', () => {
    const ERROR_WITHOUT_STEP_MAX = 0;
    const bare = Object.entries(ko).filter(([k, v]) => k.startsWith('error.') && !v.includes(' · '));
    expect(bare.length).toBeLessThanOrEqual(ERROR_WITHOUT_STEP_MAX);
  });
});
