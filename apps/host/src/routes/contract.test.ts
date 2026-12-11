import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { API } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { routes } from './index.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');
/** 라우트 표 밖에서 app.ts가 직접 받는 경로(SSE·MCP). */
const DIRECT: readonly string[] = [API.events, API.mcp];

describe('HOST API 계약', () => {
  it('host_api_contract_and_routes_are_the_same_set', () => {
    const served = new Set(routes.map((r) => `/${r.segments.join('/')}`));
    const declared = new Set<string>(Object.values(API).filter((p) => !DIRECT.includes(p)));
    expect([...declared].filter((p) => !served.has(p))).toEqual([]);
    expect([...served].filter((p) => !declared.has(p))).toEqual([]);
  });

  it('host_api_paths_are_written_only_in_contracts', () => {
    const bad: string[] = [];
    for (const dir of ['apps/host/src', 'apps/web/src'])
      for (const f of readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })) {
        if (!/\.(ts|vue)$/.test(f) || /\.test\.ts$/.test(f)) continue;
        // 주석은 빼고, `/api/` 뒤에 이름이 이어지는 문자열만 본다(접두사 검사 '/api/'는 허용).
        const code = readFileSync(join(ROOT, dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
        if (/['"`|]\/api\/\w/.test(code)) bad.push(join(dir, f));
      }
    expect(bad).toEqual([]);
  });
});
