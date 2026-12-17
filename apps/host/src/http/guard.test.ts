import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { admitBrowser, admitHost, trustRelayOrigin } from './guard.ts';

const status = (host: string) => {
  let code = 200;
  const res = {
    writeHead: (c: number) => {
      code = c;
      return { end: () => {} };
    },
  } as unknown as ServerResponse;
  admitHost({ url: '/api/health', headers: { host } } as IncomingMessage, res);
  return code;
};

describe('host_001 tailnet 경계', () => {
  it('host_001_tailnet_only: 루프백·tailnet(100.64/10·*.ts.net)만 받고 공개·LAN 주소 이름은 421', () => {
    for (const ok of ['127.0.0.1:5310', 'localhost', '100.64.1.5:8788', '100.127.255.1', 'pc.tail1234.ts.net'])
      expect(status(ok), ok).toBe(200);
    for (const bad of [
      'bitten.example.com',
      '203.0.113.7',
      '192.168.0.10:8788',
      '100.128.0.1',
      'evil.ts.net.example.com',
    ])
      expect(status(bad), bad).toBe(421);
  });
});

describe('relay_001 중계 Origin', () => {
  const post = (origin: string) => {
    let code = 200;
    const res = {
      setHeader: () => {},
      writeHead: (c: number) => {
        code = c;
        return { end: () => {} };
      },
    } as unknown as ServerResponse;
    admitBrowser({ method: 'POST', headers: { origin } } as IncomingMessage, res);
    return code;
  };

  it('relay_001_trusts_only_configured_relay_origin', () => {
    expect(post('https://relay.example.app')).toBe(403);
    trustRelayOrigin('wss://relay.example.app');
    expect(post('https://relay.example.app')).toBe(200);
    expect(post('https://other.example.app')).toBe(403);
  });
});
