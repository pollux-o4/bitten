// UI-002: 화면에서 쓰는 문구 키는 사전에 있어야 한다. 템플릿 안 t('…')는 타입 검사가 놓칠 수 있어 소스를 직접 읽는다.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ko } from '@bitten/ui';
import { describe, expect, it } from 'vitest';

const ROOTS = [import.meta.dirname, join(import.meta.dirname, '../../../packages/ui/src')];
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules'
      ? []
      : e.isDirectory()
        ? walk(join(dir, e.name))
        : /\.(vue|ts)$/.test(e.name) && !e.name.endsWith('.test.ts')
          ? [join(dir, e.name)]
          : [],
  );

describe('ui_002_copy_usage', () => {
  it("ui_002_every_used_key_exists: t('키')로 쓴 문구 키는 모두 사전에 있다", () => {
    const missing = ROOTS.flatMap(walk).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/\bt\(\s*'([a-z][\w.]+)'/g)]
        .map((m) => m[1] as string)
        .filter((k) => !(k in ko))
        .map((k) => `${f.split('/src/').pop()}: ${k}`),
    );
    expect([...new Set(missing)]).toEqual([]);
  });
});
