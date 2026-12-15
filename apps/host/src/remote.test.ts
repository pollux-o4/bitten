import { SERVE_PORT_DEFAULT } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { remoteFrom, servePortFromEnv } from './remote.ts';

describe('UI-008 원격 접속 상태', () => {
  it.each([
    ['설치 안 됨', undefined, undefined, undefined, { tailscale: 'missing' }],
    ['로그인 전', { BackendState: 'NeedsLogin' }, undefined, undefined, { tailscale: 'stopped' }],
    [
      '연결됨 · 주소 없음',
      { BackendState: 'Running' },
      {},
      undefined,
      { tailscale: 'running', port: SERVE_PORT_DEFAULT },
    ],
    [
      '연결됨 · serve 주소',
      { BackendState: 'Running' },
      { Web: { 'pc.tail1.ts.net:443': {} } },
      443,
      { tailscale: 'running', port: 443, url: 'https://pc.tail1.ts.net' },
    ],
    [
      '연결됨 · IPv4만 주소로',
      { BackendState: 'Running', Self: { TailscaleIPs: ['fd7a:115c::1', '100.64.0.7'] } },
      {},
      undefined,
      { tailscale: 'running', port: SERVE_PORT_DEFAULT, ip: '100.64.0.7' },
    ],
  ])('ui_008_remote_state: %s', (_, status, serve, port, want) => {
    expect(remoteFrom(status, serve, port)).toEqual(want);
  });
});

describe('SHARE-012 serve 포트 선택·URL 표기·환경 파싱', () => {
  it.each([
    [
      '기본 포트(41873)는 url에 포트 포함, 443은 무시',
      { Web: { 'pc.tail1.ts.net:443': {}, 'pc.tail1.ts.net:41873': {} } },
      undefined,
      { tailscale: 'running', port: SERVE_PORT_DEFAULT, url: `https://pc.tail1.ts.net:${SERVE_PORT_DEFAULT}` },
    ],
    [
      '443만 열려 있으면 기본 포트로는 url 없음',
      { Web: { 'pc.tail1.ts.net:443': {} } },
      undefined,
      { tailscale: 'running', port: SERVE_PORT_DEFAULT },
    ],
    [
      '사용자 지정 포트는 해당 키만 찾고 url에 포트 포함',
      { Web: { 'pc.tail1.ts.net:41873': {}, 'pc.tail1.ts.net:8443': {} } },
      8443,
      { tailscale: 'running', port: 8443, url: 'https://pc.tail1.ts.net:8443' },
    ],
    [
      '포트 443 지정 시 url에서 :443 생략',
      { Web: { 'pc.tail1.ts.net:443': {} } },
      443,
      { tailscale: 'running', port: 443, url: 'https://pc.tail1.ts.net' },
    ],
  ])('share_012_remote_port: %s', (_, serve, port, want) => {
    expect(remoteFrom({ BackendState: 'Running' }, serve, port)).toEqual(want);
  });

  it.each([
    ['미설정', {}, SERVE_PORT_DEFAULT],
    ['유효한 포트', { BITTEN_SERVE_PORT: '8443' }, 8443],
    ['최솟값 1', { BITTEN_SERVE_PORT: '1' }, 1],
    ['최댓값 65535', { BITTEN_SERVE_PORT: '65535' }, 65535],
    ['빈 문자열', { BITTEN_SERVE_PORT: '' }, SERVE_PORT_DEFAULT],
    ['0은 무효', { BITTEN_SERVE_PORT: '0' }, SERVE_PORT_DEFAULT],
    ['65536은 무효', { BITTEN_SERVE_PORT: '65536' }, SERVE_PORT_DEFAULT],
    ['음수는 무효', { BITTEN_SERVE_PORT: '-1' }, SERVE_PORT_DEFAULT],
    ['소수는 무효', { BITTEN_SERVE_PORT: '443.5' }, SERVE_PORT_DEFAULT],
    ['숫자 아님', { BITTEN_SERVE_PORT: 'abc' }, SERVE_PORT_DEFAULT],
  ])('share_012_serve_port_env: %s', (_, env, want) => {
    expect(servePortFromEnv(env)).toBe(want);
  });
});
