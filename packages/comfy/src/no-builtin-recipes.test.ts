import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ADR-0005 · WF-002: 생성은 사용자 워크플로 실행뿐이다. 내장 레시피(모델 프리셋·편집 작업 그래프)를 싣지 않는다.
const root = join(import.meta.dirname, '..');
const self = import.meta.filename;
/** 예전 내장 레시피만 쓰던 모델 파일 이름 조각. 이 파일 자신에 걸리지 않게 나눠 적는다. */
const MARKERS = [['int8', 'convrot'].join('_'), ['class', 'ified'].join('')];

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

describe('WF-002 내장 레시피 없음', () => {
  it('wf_002_no_builtin_recipes: 프리셋 워크플로 폴더·레시피 모듈이 없다', () => {
    expect(existsSync(join(root, 'workflows'))).toBe(false);
    expect(existsSync(join(root, 'src', 'templates.ts'))).toBe(false);
    expect(existsSync(join(root, 'src', 'tasks.ts'))).toBe(false);
  });

  it('wf_002_no_builtin_recipes: src에 레시피 전용 모델 이름이 없다', () => {
    const hits = files(join(root, 'src'))
      .filter((f) => f !== self)
      .flatMap((f) => {
        const text = readFileSync(f, 'utf8');
        return MARKERS.filter((m) => text.includes(m)).map((m) => `${f}: ${m}`);
      });
    expect(hits).toEqual([]);
  });
});
