import { describe, expect, it } from 'vitest';
import { route } from './route.ts';
import { createRouter } from './router.ts';

const ok = () => ({ status: 204 as const });

describe('HOST 라우터', () => {
  it('host_router_literal_beats_param_regardless_of_order', () => {
    const byId = route('POST', '/api/assets/:id', ok);
    const trash = route('POST', '/api/assets/trash', ok);
    const r = createRouter([byId, trash]);
    expect(r.match('POST', '/api/assets/trash')?.route).toBe(trash);
    expect(r.match('POST', '/api/assets/a-1')?.params).toEqual({ id: 'a-1' });
  });

  it('host_router_param_rules_block_path_tricks', () => {
    const r = createRouter([
      route('GET', '/api/workflows/:workflowId', ok),
      route('GET', '/api/engines/:id/official/thumb/:file', ok),
    ]);
    expect(r.match('GET', `/api/workflows/${encodeURIComponent('e:a/b.json')}`)?.params).toEqual({
      workflowId: 'e:a/b.json',
    });
    expect(r.match('GET', `/api/workflows/${encodeURIComponent('e:a/../x')}`)).toBeNull();
    expect(r.match('GET', `/api/workflows/${encodeURIComponent('e:../x')}`)).toBeNull();
    expect(r.match('GET', '/api/engines/e1/official/thumb/a.webp')?.params).toEqual({ id: 'e1', file: 'a.webp' });
    expect(r.match('GET', '/api/engines/e.1/official/thumb/a.webp')).toBeNull();
    expect(r.match('DELETE', '/api/workflows/x')).toBeNull();
  });
});
