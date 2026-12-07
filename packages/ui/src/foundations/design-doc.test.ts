import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_IDS, sections } from './design-doc';

const md = readFileSync(join(import.meta.dirname, 'DESIGN.md'), 'utf8');
const ids = new Set(sections(md).map((s) => s.id));

describe('DESIGN.md 렌더 문법', () => {
  it('들여쓴 목록은 중첩 목록으로 렌더한다', () => {
    const [s] = sections('- a\n  - b\n  - c\n- d');
    expect(s?.html).toBe('<ul><li>a<ul><li>b</li><li>c</li></ul></li><li>d</li></ul>');
  });
});

describe('DESIGN.md 절 번호(고정 ID)', () => {
  it('시연을 붙이는 절 번호가 DESIGN.md에 모두 있다', () => {
    expect(DEMO_IDS.filter((id) => !ids.has(id))).toEqual([]);
  });

  it('저장소가 참조하는 `DESIGN.md §N`이 모두 DESIGN.md에 있다', () => {
    // git grep 경로는 cwd 기준 → 저장소 루트 전체를 뜻하는 `:/` 사용
    const refs = execFileSync('git', ['grep', '-hoE', 'DESIGN\\.md`? §[0-9]+', '--', ':/', ':!/vendor'], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
    });
    const used = new Set(refs.match(/§\d+/g)?.map((r) => r.slice(1)));
    expect([...used].filter((id) => !ids.has(id))).toEqual([]);
  });
});
