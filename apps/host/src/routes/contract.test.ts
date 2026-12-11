import { API } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { routes } from './index.ts';

// 계약 SSoT: contracts의 API 경로 뿌리마다 host가 실제로 받는 라우트가 있다(클라이언트·서버 경로가 어긋나면 실패).
describe('HOST API 계약', () => {
  it('host_api_every_contract_root_is_served', () => {
    const served = routes.map((r) => `/${r.segments.join('/')}`);
    // events(SSE)·mcp는 라우트 표 밖에서 직접 받는다(app.ts).
    const roots = Object.entries(API).filter(([k]) => k !== 'events' && k !== 'mcp');
    const missing = roots.filter(([, path]) => !served.some((p) => p === path || p.startsWith(`${path}/`)));
    expect(missing).toEqual([]);
  });
});
