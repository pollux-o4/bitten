import { generateKeyPairSync } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createLicenseVerifier } from '@bitten/contracts/license-token';
import { expect } from 'vitest';
import { createIssuer, memoryRateStore } from './issue.ts';
import { type ConfirmResult, createTossService } from './toss.ts';
import { createWaitlistHandler, memoryWaitlistStore } from './waitlist.ts';

const feature = await loadFeature('apps/issuer/features/ISS-002.feature');
const keys = generateKeyPairSync('ed25519');
const privateKeyPem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const verify = createLicenseVerifier(keys.publicKey.export({ type: 'spki', format: 'pem' }).toString());
const ROLE = 'role-pro';

const okFetch = async () => ({ ok: true, json: async () => ({ status: 'DONE' }) });

describeFeature(feature, ({ Scenario }) => {
  Scenario('토스 결제가 확인되면 라이선스 토큰을 발급한다', ({ Given, When, Then }) => {
    const store = memoryRateStore();
    const issue = createIssuer({ privateKeyPem, roleId: ROLE, store, now: () => 1_000 });
    const toss = createTossService({ store, issue, roleId: ROLE, priceKrw: 29_000 });
    let orderId = '';
    let got: ConfirmResult;

    Given('유효한 토스 주문과 결제 확인 응답', async () => {
      const order = await toss.createOrder('pro');
      if (!order.ok) throw new Error('주문 생성 실패');
      orderId = order.orderId;
    });
    When('토스 결제 확인을 요청하면', async () => {
      got = await toss.confirmToss(okFetch, 'test-secret', { paymentKey: 'pk_1', orderId, amount: 29_000 });
    });
    Then('앱이 받아 주는 라이선스 토큰을 발급한다', () => {
      if (!got.ok) throw new Error('발급 실패');
      expect(verify(got.token)).toEqual({
        ok: { plan: 'pro', holder: `discord:toss:${orderId}`, issuedAt: 1_000, expiresAt: 1_000 + 31 * 86_400_000 },
      });
    });
  });

  Scenario('결제 금액이 주문 금액과 다르면 거절한다', ({ Given, When, Then }) => {
    const store = memoryRateStore();
    const issue = createIssuer({ privateKeyPem, roleId: ROLE, store });
    const toss = createTossService({ store, issue, roleId: ROLE, priceKrw: 29_000 });
    let orderId = '';
    let got: ConfirmResult;

    Given('저장된 주문 금액과 다른 결제 확인 요청', async () => {
      const order = await toss.createOrder('pro');
      if (!order.ok) throw new Error('주문 생성 실패');
      orderId = order.orderId;
    });
    When('토스 결제 확인을 요청하면', async () => {
      got = await toss.confirmToss(okFetch, 'test-secret', { paymentKey: 'pk_1', orderId, amount: 1_000 });
    });
    Then('"amount-mismatch"로 거절한다', () => {
      expect(got).toEqual({ ok: false, status: 400, error: 'amount-mismatch' });
    });
  });

  Scenario('같은 주문 ID로 중복 요청해도 한 번만 발급한다', ({ Given, When, Then }) => {
    const store = memoryRateStore();
    let issueCalls = 0;
    const baseIssue = createIssuer({ privateKeyPem, roleId: ROLE, store });
    const toss = createTossService({
      store,
      issue: async (req) => {
        issueCalls += 1;
        return baseIssue(req);
      },
      roleId: ROLE,
      priceKrw: 29_000,
    });
    let orderId = '';
    let first: ConfirmResult;
    let second: ConfirmResult;

    Given('이미 발급 완료된 토스 주문', async () => {
      const order = await toss.createOrder('pro');
      if (!order.ok) throw new Error('주문 생성 실패');
      orderId = order.orderId;
      first = await toss.confirmToss(okFetch, 'test-secret', { paymentKey: 'pk_1', orderId, amount: 29_000 });
    });
    When('같은 주문 ID로 다시 결제 확인을 요청하면', async () => {
      second = await toss.confirmToss(okFetch, 'test-secret', { paymentKey: 'pk_1', orderId, amount: 29_000 });
    });
    Then('새 토큰을 발급하지 않고 기존 결과를 반환한다', () => {
      expect(issueCalls).toBe(1);
      expect(second).toEqual(first);
    });
  });

  Scenario('대기자 등록은 유효한 이메일과 동의를 받아 저장하고 중복은 거부한다', ({ Given, When, Then }) => {
    const handle = createWaitlistHandler({ store: memoryWaitlistStore(), rateStore: memoryRateStore() });
    let firstStatus = 0;
    let secondStatus = 0;

    Given('비어 있는 대기자 저장소', () => {});
    When('유효한 이메일과 동의로 등록하고 같은 이메일로 다시 요청하면', async () => {
      const req = {
        method: 'POST',
        pathname: '/waitlist',
        rawBody: JSON.stringify({ email: 'User@Example.com', consent: true }),
        ip: '127.0.0.1',
      };
      firstStatus = (await handle(req)).status;
      secondStatus = (await handle(req)).status;
    });
    Then('첫 요청은 200으로 저장되고 두 번째도 200으로 처리한다', () => {
      expect(firstStatus).toBe(200);
      expect(secondStatus).toBe(200);
    });
  });
});
