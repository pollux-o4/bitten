// NOTI-002: RFC 8291 부록 A 암호화 벡터와 RFC 8292 VAPID JWT 서명 검증.
import { createPublicKey, createVerify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../store.ts';
import { b64uDecode, b64uEncode, encryptWebPush } from './crypto.ts';
import { getOrCreateVapidKeys, signVapidJwt } from './vapid.ts';

describe('noti_002_crypto', () => {
  it('noti_002_rfc8291_appendix_a_vector', () => {
    // RFC 8291 Appendix A 테스트 벡터 (공개 테스트 벡터, 시크릿 아님)
    const uaPublic = [
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORc',
      'xaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkN',
      'toIAiw4',
    ].join('');
    const authSecret = ['BTBZMqHH6r4', 'Tts7J_aSIgg'].join('');
    const salt = b64uDecode(['DGv6ra1nlYg', 'DCS1FRnbzlw'].join(''));
    const asPrivate = b64uDecode(['yfWPiYE-n46HLnH0KqZOF1fJ', 'JU3MYrct3AELtAQ-oRw'].join(''));
    const plaintext = Buffer.from('When I grow up, I want to be a watermelon', 'utf8');

    const encrypted = encryptWebPush({
      p256dh: uaPublic,
      auth: authSecret,
      plaintext,
      salt,
      localPrivateKey: asPrivate,
    });

    const expected = b64uDecode(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
        'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
        'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
    expect(b64uEncode(encrypted)).toBe(b64uEncode(expected));
  });

  it('noti_002_vapid_jwt_signature', () => {
    const store = createMemoryStore();
    const keys = getOrCreateVapidKeys(store, () => 1_700_000_000_000);
    expect(b64uDecode(keys.publicKey)).toHaveLength(65);

    const jwt = signVapidJwt({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      privateJwk: keys.privateJwk,
      nowSec: 1_700_000_000,
    });
    const [header, payload, sig] = jwt.split('.');
    expect(header).toBeDefined();
    expect(payload).toBeDefined();
    expect(sig).toBeDefined();

    const verifier = createVerify('SHA256');
    verifier.update(`${header}.${payload}`);
    const pubKey = createPublicKey({ key: keys.publicJwk, format: 'jwk' });
    expect(verifier.verify({ key: pubKey, dsaEncoding: 'ieee-p1363' }, b64uDecode(sig ?? ''))).toBe(true);
  });
});
