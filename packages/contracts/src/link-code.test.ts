import { describe, expect, it } from 'vitest';
import { encodeLinkCode, LINK_CODE_PREFIX, type LinkCode, parseLinkCode } from './link-code.ts';

const B43_A = 'A'.repeat(43);
const B43_S = 's'.repeat(43);

describe('share_018_link_code', () => {
  it('share_018_link_code_roundtrip: relay·tailnet 연결 코드를 왕복 인코딩·디코딩한다', () => {
    const relay: LinkCode = {
      name: '내 방',
      fingerprint: B43_A,
      secret: B43_S,
      expiresAt: 1_800_000_000_000,
      endpoint: { kind: 'relay', url: 'https://relay.example.com/r/room1/', key: 'pk123', psk: 'psk456' },
    };
    const encoded = encodeLinkCode(relay);
    expect(encoded.startsWith(LINK_CODE_PREFIX)).toBe(true);
    expect(parseLinkCode(`  ${encoded}\n`)).toEqual(relay);

    const tailnet: LinkCode = {
      name: 'Studio',
      fingerprint: B43_A,
      secret: B43_S,
      expiresAt: 1_800_000_000_000,
      endpoint: { kind: 'tailnet', url: 'https://studio.tail.ts.net' },
    };
    expect(parseLinkCode(encodeLinkCode(tailnet))).toEqual(tailnet);
  });

  it('share_018_link_code_reject_invalid: 접두 불일치·http 주소·길이 초과를 거부한다', () => {
    expect(parseLinkCode('bw1.abc')).toBeUndefined();
    expect(parseLinkCode('bl1.not-base64!!!')).toBeUndefined();
    const badHttp = encodeLinkCode({
      name: 'ok',
      fingerprint: B43_A,
      secret: B43_S,
      expiresAt: 100,
      endpoint: { kind: 'tailnet', url: 'http://insecure.example.com' },
    });
    expect(parseLinkCode(badHttp)).toBeUndefined();
    const longName = encodeLinkCode({
      name: 'a'.repeat(33),
      fingerprint: B43_A,
      secret: B43_S,
      expiresAt: 100,
      endpoint: { kind: 'tailnet', url: 'https://ok.example.com' },
    });
    expect(parseLinkCode(longName)).toBeUndefined();
  });
});
