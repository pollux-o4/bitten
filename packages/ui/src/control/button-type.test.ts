import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** form 안의 <button>은 type이 없으면 submit이 된다. 다이얼 클릭이 생성을 일으킨 결함의 재발 방지. */
const root = join(__dirname, '..');
const vueFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? vueFiles(join(dir, e.name)) : e.name.endsWith('.vue') ? [join(dir, e.name)] : [],
  );

describe('button type', () => {
  it('모든 <button>은 type을 명시한다', () => {
    const missing = vueFiles(root).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/<button\b[^>]*>/g)]
        .filter((m) => !/\btype=/.test(m[0]))
        .map(() => f.slice(root.length + 1)),
    );
    expect(missing).toEqual([]);
  });
});
