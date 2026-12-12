import { describe, expect, it } from 'vitest';
import { remoteFrom } from './remote.ts';

describe('UI-008 원격 접속 상태', () => {
  it.each([
    ['설치 안 됨', undefined, undefined, { tailscale: 'missing' }],
    ['로그인 전', { BackendState: 'NeedsLogin' }, undefined, { tailscale: 'stopped' }],
    ['연결됨 · 주소 없음', { BackendState: 'Running' }, {}, { tailscale: 'running' }],
    [
      '연결됨 · serve 주소',
      { BackendState: 'Running' },
      { Web: { 'pc.tail1.ts.net:443': {} } },
      { tailscale: 'running', url: 'https://pc.tail1.ts.net' },
    ],
    [
      '연결됨 · IPv4만 주소로',
      { BackendState: 'Running', Self: { TailscaleIPs: ['fd7a:115c::1', '100.64.0.7'] } },
      {},
      { tailscale: 'running', ip: '100.64.0.7' },
    ],
  ])('ui_008_remote_state: %s', (_, status, serve, want) => {
    expect(remoteFrom(status, serve)).toEqual(want);
  });
});
