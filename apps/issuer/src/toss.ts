import { randomBytes } from 'node:crypto';
import type { ClaimRequest, ClaimResult, RateStore } from './issue.ts';

export type OrderResult =
  | { ok: true; orderId: string; amount: number; orderName: string }
  | { ok: false; status: number; error: string };
export type ConfirmResult =
  | { ok: true; token: string; expiresAt: number }
  | { ok: false; status: number; error: string };

export interface TossConfirmInput {
  readonly paymentKey: string;
  readonly orderId: string;
  readonly amount: number;
}

export interface TossDeps {
  readonly store: RateStore;
  readonly issue: (req: ClaimRequest) => Promise<ClaimResult>;
  readonly roleId: string;
  readonly priceKrw: number | undefined;
  readonly now?: () => number;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

const TOSS_CONFIRM_URL = 'https://api.tosspayments.com/v1/payments/confirm';
const REPLAY_TTL_MS = 10 * 60 * 1000;
const REPLAY_MAX = 1000;

type Issued = { token: string; expiresAt: number };

/** 성공 페이지 새로고침용 단기 보관. 오래된 것부터 빠지는 삽입 순서 Map이라 정리 비용이 O(만료 개수). */
export function createReplayCache(now: () => number, ttlMs = REPLAY_TTL_MS, max = REPLAY_MAX) {
  const items = new Map<string, Issued & { at: number }>();
  const sweep = () => {
    for (const [key, item] of items) {
      if (items.size <= max && now() - item.at < ttlMs) break;
      items.delete(key);
    }
  };
  return {
    get(key: string): Issued | undefined {
      sweep();
      const item = items.get(key);
      return item ? { token: item.token, expiresAt: item.expiresAt } : undefined;
    },
    set(key: string, value: Issued): void {
      items.set(key, { ...value, at: now() });
      sweep();
    },
    get size() {
      return items.size;
    },
  };
}
type ReplayCache = Pick<ReturnType<typeof createReplayCache>, 'get' | 'set'>;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isValidConfirmInput({ paymentKey, orderId, amount }: TossConfirmInput): boolean {
  return Boolean(paymentKey && orderId && Number.isSafeInteger(amount) && amount > 0);
}

async function callTossConfirm(
  fetchFn: FetchLike,
  secret: string,
  input: TossConfirmInput,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const auth = Buffer.from(`${secret}:`).toString('base64');
  const res = await fetchFn(TOSS_CONFIRM_URL, {
    method: 'POST',
    headers: { authorization: `Basic ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) return { ok: false, status: 502, error: 'confirm-failed' };
  const body = (await res.json()) as { status?: unknown } | null;
  if (body?.status !== 'DONE') return { ok: false, status: 400, error: 'not-done' };
  return { ok: true };
}

export type IssueOnceResult =
  | { status: 'issued'; token: string; expiresAt: number }
  | { status: 'duplicate'; cached?: { token: string; expiresAt: number } }
  | { status: 'rejected'; reason: string };

export async function issueOnce({
  store,
  issue,
  roleId,
  doneKey,
  userId,
  now,
  cache,
}: {
  store: RateStore;
  issue: (req: ClaimRequest) => Promise<ClaimResult>;
  roleId: string;
  doneKey: string;
  userId: string;
  now: () => number;
  cache?: ReplayCache;
}): Promise<IssueOnceResult> {
  if ((await store.load(doneKey)).length > 0) {
    const cached = cache?.get(doneKey);
    return cached ? { status: 'duplicate', cached } : { status: 'duplicate' };
  }
  const result = await issue({ userId, roles: [roleId] });
  if ('rejected' in result) return { status: 'rejected', reason: result.rejected };
  await store.save(doneKey, [now()]);
  cache?.set(doneKey, result);
  return { status: 'issued', token: result.token, expiresAt: result.expiresAt };
}

export function createTossService({ store, issue, roleId, priceKrw, now = Date.now }: TossDeps) {
  const issuedCache = createReplayCache(now);

  async function createOrder(plan = 'pro'): Promise<OrderResult> {
    if (!priceKrw || !Number.isSafeInteger(priceKrw) || priceKrw <= 0) {
      return { ok: false, status: 503, error: 'unconfigured' };
    }
    const orderId = randomBytes(12).toString('hex');
    await store.save(`toss:order:${orderId}`, [priceKrw]);
    return { ok: true, orderId, amount: priceKrw, orderName: `bitten ${plan}` };
  }

  function toDuplicateResult(cached?: { token: string; expiresAt: number }): ConfirmResult {
    return cached ? { ok: true, ...cached } : { ok: false, status: 409, error: 'already-issued' };
  }

  async function confirmToss(
    fetchFn: FetchLike,
    secret: string | undefined,
    input: TossConfirmInput,
  ): Promise<ConfirmResult> {
    if (!secret) return { ok: false, status: 503, error: 'unconfigured' };
    if (!isValidConfirmInput(input)) return { ok: false, status: 400, error: 'invalid-params' };
    const { orderId, amount } = input;
    const doneKey = `toss:done:${orderId}`;

    if ((await store.load(doneKey)).length > 0) return toDuplicateResult(issuedCache.get(doneKey));

    const saved = await store.load(`toss:order:${orderId}`);
    if (saved[0] !== amount) return { ok: false, status: 400, error: 'amount-mismatch' };

    const confirmed = await callTossConfirm(fetchFn, secret, input);
    if (!confirmed.ok) return confirmed;

    const issued = await issueOnce({
      store,
      issue,
      roleId,
      doneKey,
      userId: `toss:${orderId}`,
      now,
      cache: issuedCache,
    });
    if (issued.status === 'duplicate') return toDuplicateResult(issued.cached);
    if (issued.status === 'rejected') return { ok: false, status: 429, error: issued.reason };
    return { ok: true, token: issued.token, expiresAt: issued.expiresAt };
  }

  return { createOrder, confirmToss };
}

export function renderBuyHtml(): string {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>bitten Pro</title>
<script src="https://js.tosspayments.com/v2/standard"></script></head>
<body><h1>bitten Pro</h1><div id="payment-method"></div><div id="agreement"></div>
<button id="pay" disabled>결제하기</button><p id="err"></p>
<script>
(async () => {
  const res = await fetch('/payments/toss/order', { method: 'POST' });
  if (!res.ok) { document.getElementById('err').textContent = '주문을 준비할 수 없습니다.'; return; }
  const { orderId, amount, orderName, clientKey } = await res.json();
  const widgets = TossPayments(clientKey).widgets({ customerKey: TossPayments.ANONYMOUS });
  await widgets.setAmount({ currency: 'KRW', value: amount });
  await Promise.all([
    widgets.renderPaymentMethods({ selector: '#payment-method' }),
    widgets.renderAgreement({ selector: '#agreement' }),
  ]);
  const btn = document.getElementById('pay');
  btn.disabled = false;
  btn.addEventListener('click', () => widgets.requestPayment({
    orderId, orderName,
    successUrl: location.origin + '/payments/toss/success',
    failUrl: location.origin + '/payments/toss/fail',
  }));
})();
</script></body></html>`;
}

export function renderSuccessHtml(token: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>발급 완료</title></head><body><h1>라이선스 키</h1><pre>${escapeHtml(token)}</pre></body></html>`;
}

export function renderFailHtml(code: string, message: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>결제 실패</title></head><body><h1>결제 실패</h1><p>${escapeHtml(code)}</p><p>${escapeHtml(message)}</p></body></html>`;
}
