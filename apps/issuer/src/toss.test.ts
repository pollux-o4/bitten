import { generateKeyPairSync } from 'node:crypto';
import { createLicenseVerifier } from '@bitten/contracts/license-token';
import { describe, expect, it, vi } from 'vitest';
import { createIssuer, memoryRateStore } from './issue.ts';
import { createReplayCache, createTossService, type FetchLike } from './toss.ts';

const TEST_SECRET = 'test-toss-secret-key';
const ROLE = 'role-pro';
const PRICE = 9900;

function makeSetup() {
  const keys = generateKeyPairSync('ed25519');
  const privateKeyPem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const verify = createLicenseVerifier(keys.publicKey.export({ type: 'spki', format: 'pem' }).toString());
  const store = memoryRateStore();
  const now = () => 1_700_000_000_000;
  const realIssue = createIssuer({ privateKeyPem, roleId: ROLE, store, now });
  const issue = vi.fn(realIssue);
  const service = createTossService({ store, issue, roleId: ROLE, priceKrw: PRICE, now });
  return { service, issue, verify };
}

describe('ISS-002 토스페이먼츠 결제 발급', () => {
  it('iss_002_toss_confirm_failure: confirm이 실패하면 발급하지 않는다', async () => {
    const { service, issue } = makeSetup();
    const order = await service.createOrder('pro');
    if (!order.ok) throw new Error('order failed');

    const fakeFetch: FetchLike = vi.fn(async () => ({
      ok: false,
      json: async () => ({ code: 'REJECT_CARD' }),
    }));

    const res = await service.confirmToss(fakeFetch, TEST_SECRET, {
      paymentKey: 'pk_test_4',
      orderId: order.orderId,
      amount: PRICE,
    });

    expect(res).toEqual({ ok: false, status: 502, error: 'confirm-failed' });
    expect(issue).not.toHaveBeenCalled();
  });
});

describe('replay cache', () => {
  it('iss_002_replay_cache_drops_expired_and_caps_size', () => {
    let t = 0;
    const cache = createReplayCache(() => t, 1000, 2);
    cache.set('a', { token: 'A', expiresAt: 1 });
    cache.set('b', { token: 'B', expiresAt: 1 });
    cache.set('c', { token: 'C', expiresAt: 1 });
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(2);
    t = 1000;
    expect(cache.get('c')).toBeUndefined();
    expect(cache.size).toBe(0);
  });
});
