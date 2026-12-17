import { createHmac, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createIssuer, memoryRateStore } from './issue.ts';
import { createPaymentWebhookHandler, toLicenseOrder, verifyWebhookSignature } from './payment-webhook.ts';

const TEST_SECRET = 'test-webhook-secret-key';

function signWebhook(rawBody: string, ts: number, secret = TEST_SECRET): string {
  const h1 = createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest('hex');
  return `ts=${ts};h1=${h1}`;
}

describe('ISS-001 결제 웹훅', () => {
  it('iss_001_payment_webhook_valid_signature: 정상 서명과 허용 시간 안 요청을 통과시킨다', () => {
    const rawBody = JSON.stringify({ event_type: 'transaction.completed', data: { id: 'txn_01' } });
    const nowSec = 1_700_000_100;
    const header = signWebhook(rawBody, 1_700_000_000);

    expect(verifyWebhookSignature(rawBody, header, TEST_SECRET, nowSec)).toBe(true);
  });

  it('iss_001_payment_webhook_tampered_body: 본문이 변조되거나 비밀이 다르면 거절한다', () => {
    const rawBody = JSON.stringify({ event_type: 'transaction.completed', data: { id: 'txn_01' } });
    const header = signWebhook(rawBody, 1_700_000_000);

    expect(verifyWebhookSignature(`${rawBody} `, header, TEST_SECRET, 1_700_000_010)).toBe(false);
    expect(verifyWebhookSignature(rawBody, header, 'wrong-secret', 1_700_000_010)).toBe(false);
  });

  it('iss_001_payment_webhook_expired_timestamp: 허용 시간 범위를 벗어난 타임스탬프는 거절한다', () => {
    const rawBody = '{"event_type":"transaction.completed"}';
    const ts = 1_700_000_000;
    const header = signWebhook(rawBody, ts);

    expect(verifyWebhookSignature(rawBody, header, TEST_SECRET, ts + 301)).toBe(false);
    expect(verifyWebhookSignature(rawBody, header, TEST_SECRET, ts - 301)).toBe(false);
    expect(verifyWebhookSignature(rawBody, header, TEST_SECRET, ts + 300)).toBe(true);
  });

  it('iss_001_payment_webhook_malformed_header: 깨지거나 누락된 서명 헤더는 거절한다', () => {
    const rawBody = '{"event_type":"transaction.completed"}';
    const nowSec = 1_700_000_000;

    expect(verifyWebhookSignature(rawBody, '', TEST_SECRET, nowSec)).toBe(false);
    expect(verifyWebhookSignature(rawBody, 'ts=1700000000', TEST_SECRET, nowSec)).toBe(false);
    expect(verifyWebhookSignature(rawBody, 'h1=abcd', TEST_SECRET, nowSec)).toBe(false);
    expect(verifyWebhookSignature(rawBody, `ts=notanumber;h1=${'a'.repeat(64)}`, TEST_SECRET, nowSec)).toBe(false);
    expect(verifyWebhookSignature(rawBody, 'ts=1700000000;h1=not-hex', TEST_SECRET, nowSec)).toBe(false);
  });

  it('iss_001_payment_webhook_event_filter: transaction.completed만 주문으로 변환하고 나머지는 무시한다', () => {
    expect(
      toLicenseOrder({
        event_type: 'transaction.completed',
        data: { id: 'txn_100', customer: { email: 'buyer@example.com' } },
      }),
    ).toEqual({ orderId: 'txn_100', email: 'buyer@example.com', plan: 'pro' });

    expect(
      toLicenseOrder({
        event_type: 'transaction.completed',
        data: { id: 'txn_101', custom_data: { email: 'fallback@example.com' } },
      }),
    ).toEqual({ orderId: 'txn_101', email: 'fallback@example.com', plan: 'pro' });

    expect(toLicenseOrder({ event_type: 'subscription.updated', data: { id: 'sub_1' } })).toEqual({
      ignore: 'subscription.updated',
    });

    expect(toLicenseOrder({ event_type: 'transaction.completed', data: { id: 'txn_102' } })).toEqual({
      ignore: 'missing-fields',
    });

    expect(toLicenseOrder(null)).toEqual({ ignore: 'invalid-event' });
  });

  it('iss_001_payment_webhook_wired_idempotent_issue: 같은 주문은 한 번만 발급하고 중복은 무시한다', async () => {
    const keys = generateKeyPairSync('ed25519');
    const privateKeyPem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const store = memoryRateStore();
    const roleId = 'role-pro';
    const nowMs = 1_700_000_050_000;
    const realIssue = createIssuer({ privateKeyPem, roleId, store, now: () => nowMs });
    const issue = vi.fn(realIssue);
    const handle = createPaymentWebhookHandler({ secret: TEST_SECRET, store, issue, roleId, now: () => nowMs });

    const rawBody = JSON.stringify({
      event_type: 'transaction.completed',
      data: { id: 'txn_dup_1', customer: { email: 'buyer@example.com' } },
    });
    const signature = signWebhook(rawBody, 1_700_000_000);

    const first = await handle({ rawBody, signature });
    const second = await handle({ rawBody, signature });

    expect(first).toEqual({ status: 200, body: { issued: true, orderId: 'txn_dup_1' } });
    expect(second).toEqual({ status: 200, body: { duplicate: true, orderId: 'txn_dup_1' } });
    expect(issue).toHaveBeenCalledTimes(1);
  });

  it('iss_001_payment_webhook_wired_invalid_signature_401: 서명이 틀리면 401을 반환하고 발급하지 않는다', async () => {
    const store = memoryRateStore();
    const issue = vi.fn();
    const handle = createPaymentWebhookHandler({
      secret: TEST_SECRET,
      store,
      issue,
      roleId: 'role-pro',
      now: () => 1_700_000_050_000,
    });

    const rawBody = JSON.stringify({
      event_type: 'transaction.completed',
      data: { id: 'txn_bad_sig', customer: { email: 'buyer@example.com' } },
    });

    const res = await handle({ rawBody, signature: signWebhook(rawBody, 1_700_000_000, 'wrong-secret') });

    expect(res).toEqual({ status: 401, body: { error: 'invalid-signature' } });
    expect(issue).not.toHaveBeenCalled();
  });
});
