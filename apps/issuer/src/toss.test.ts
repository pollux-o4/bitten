import { generateKeyPairSync } from 'node:crypto';
import { createLicenseVerifier } from '@bitten/contracts/license-token';
import { describe, expect, it, vi } from 'vitest';
import { createIssuer, memoryRateStore } from './issue.ts';
import { createTossService, type FetchLike } from './toss.ts';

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
  it('iss_002_toss_confirm_issues_license: confirm DONE이면 라이선스를 발급한다', async () => {
    const { service, verify } = makeSetup();
    const order = await service.createOrder('pro');
    expect(order.ok).toBe(true);
    if (!order.ok) return;

    const fakeFetch: FetchLike = vi.fn(async () => ({
      ok: true,
      json: async () => ({ status: 'DONE' }),
    }));

    const res = await service.confirmToss(fakeFetch, TEST_SECRET, {
      paymentKey: 'pk_test_1',
      orderId: order.orderId,
      amount: PRICE,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(verify(res.token)).toMatchObject({ ok: { plan: 'pro', holder: `discord:toss:${order.orderId}` } });
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it('iss_002_toss_rejects_tampered_amount: 저장된 금액과 다르면 confirm 없이 거절한다', async () => {
    const { service, issue } = makeSetup();
    const order = await service.createOrder('pro');
    if (!order.ok) throw new Error('order failed');

    const fakeFetch: FetchLike = vi.fn(async () => ({
      ok: true,
      json: async () => ({ status: 'DONE' }),
    }));

    const res = await service.confirmToss(fakeFetch, TEST_SECRET, {
      paymentKey: 'pk_test_2',
      orderId: order.orderId,
      amount: 100,
    });

    expect(res).toEqual({ ok: false, status: 400, error: 'amount-mismatch' });
    expect(fakeFetch).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it('iss_002_toss_idempotent_confirm: 같은 orderId 재호출은 같은 토큰을 반환한다', async () => {
    const { service, issue } = makeSetup();
    const order = await service.createOrder('pro');
    if (!order.ok) throw new Error('order failed');

    const fakeFetch: FetchLike = vi.fn(async () => ({
      ok: true,
      json: async () => ({ status: 'DONE' }),
    }));

    const first = await service.confirmToss(fakeFetch, TEST_SECRET, {
      paymentKey: 'pk_test_3',
      orderId: order.orderId,
      amount: PRICE,
    });
    const second = await service.confirmToss(fakeFetch, TEST_SECRET, {
      paymentKey: 'pk_test_3',
      orderId: order.orderId,
      amount: PRICE,
    });

    expect(first.ok).toBe(true);
    expect(second).toEqual(first);
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    expect(issue).toHaveBeenCalledTimes(1);
  });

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
