// ISS-001 진입점: Cloud Run(또는 로컬)의 HTTP 서버. 설정은 환경 변수만(CFG-001), 토큰·키는 로그에 남기지 않는다.
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { firestoreRateStore } from './firestore.ts';
import { createInteractionHandler } from './interaction.ts';
import { createIssuer, memoryRateStore } from './issue.ts';
import { createPaymentWebhookHandler } from './payment-webhook.ts';
import { createTossService, renderBuyHtml, renderFailHtml, renderSuccessHtml } from './toss.ts';
import { createWaitlistHandler, firestoreWaitlistStore, memoryWaitlistStore } from './waitlist.ts';

const MAX_WEBHOOK_BYTES = 64 * 1024;
const MAX_WAITLIST_BYTES = 2 * 1024;

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 필요`);
  return value;
};
const projectId = process.env.FIRESTORE_PROJECT; // 비우면 메모리(로컬 시험용, 재시작 시 횟수 초기화)
const roleId = env('DISCORD_ROLE_ID');
const store = projectId ? firestoreRateStore({ projectId }) : memoryRateStore();
const issue = createIssuer({
  privateKeyPem: env('BITTEN_ISSUER_KEY'),
  roleId,
  store,
});
const handle = createInteractionHandler({
  publicKeyHex: env('DISCORD_PUBLIC_KEY'),
  guildId: env('DISCORD_GUILD_ID'),
  issue,
});
const paymentHeader = (process.env.PAYMENT_SIGNATURE_HEADER || 'payment-signature').toLowerCase();
const handlePayment = createPaymentWebhookHandler({
  secret: process.env.PAYMENT_WEBHOOK_SECRET,
  store,
  issue,
  roleId,
});
const waitlistStore = projectId ? firestoreWaitlistStore({ projectId }) : memoryWaitlistStore();
const handleWaitlist = createWaitlistHandler({
  store: waitlistStore,
  rateStore: store,
  allowedOrigin: process.env.WAITLIST_ORIGIN,
});
const tossSecret = process.env.TOSS_SECRET_KEY;
const tossClientKey = process.env.TOSS_CLIENT_KEY;
const priceKrw = process.env.BITTEN_PRICE_KRW ? Number(process.env.BITTEN_PRICE_KRW) : undefined;
const toss = createTossService({ store, issue, roleId, priceKrw });

async function readBody(req: IncomingMessage, maxBytes?: number): Promise<string | null> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    total += buf.length;
    if (maxBytes !== undefined && total > maxBytes) return null;
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// 결제 결과 쿼리(paymentKey)·발급 키가 캐시나 Referer로 새지 않게 한다.
const HTML_SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
};

const landing = readFileSync(new URL('./pages/landing.html', import.meta.url), 'utf8');

type HttpResponse =
  | { kind: 'html'; status: number; html: string }
  | { kind: 'json'; status: number; body?: unknown; headers?: Record<string, string> | undefined };

type RouteHandler = (req: IncomingMessage, url: URL) => Promise<HttpResponse>;

const html = (status: number, body: string): HttpResponse => ({ kind: 'html', status, html: body });
const json = (status: number, body?: unknown, headers?: Record<string, string>): HttpResponse => ({
  kind: 'json',
  status,
  body,
  headers,
});

async function handleTossSuccess(url: URL): Promise<HttpResponse> {
  const confirmed = await toss
    .confirmToss(fetch, tossSecret, {
      paymentKey: url.searchParams.get('paymentKey') ?? '',
      orderId: url.searchParams.get('orderId') ?? '',
      amount: Number(url.searchParams.get('amount') ?? '0'),
    })
    .catch(() => ({ ok: false as const, status: 500, error: 'internal' }));
  return confirmed.ok
    ? html(200, renderSuccessHtml(confirmed.token))
    : html(confirmed.status, renderFailHtml(confirmed.error, '결제 확인 실패'));
}

async function handleTossOrder(): Promise<HttpResponse> {
  if (!tossSecret || !tossClientKey) return json(503, { error: 'unconfigured' });
  const order = await toss.createOrder('pro');
  return order.ok
    ? json(200, { orderId: order.orderId, amount: order.amount, orderName: order.orderName, clientKey: tossClientKey })
    : json(order.status, { error: order.error });
}

async function handlePaymentWebhook(req: IncomingMessage): Promise<HttpResponse> {
  const rawBody = await readBody(req, MAX_WEBHOOK_BYTES);
  if (rawBody === null) return json(413, { error: 'payload-too-large' });
  const out = await handlePayment({ rawBody, signature: String(req.headers[paymentHeader] ?? '') }).catch(
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : 'webhook failed');
      return { status: 500, body: { error: 'internal' } };
    },
  );
  return json(out.status, out.body);
}

async function handleDiscordInteraction(req: IncomingMessage): Promise<HttpResponse> {
  const body = (await readBody(req)) ?? '';
  const out = await handle({
    body,
    signature: String(req.headers['x-signature-ed25519'] ?? ''),
    timestamp: String(req.headers['x-signature-timestamp'] ?? ''),
  }).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : 'issue failed');
    return { status: 500, body: { error: 'internal' } };
  });
  return json(out.status, out.body);
}

async function handleWaitlistRoute(req: IncomingMessage, url: URL): Promise<HttpResponse> {
  const rawBody = req.method === 'POST' ? await readBody(req, MAX_WAITLIST_BYTES) : '';
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')[0]
    ?.trim();
  const out = await handleWaitlist({
    method: req.method ?? 'GET',
    pathname: url.pathname,
    rawBody,
    ip: forwarded || req.socket.remoteAddress || 'unknown',
    origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
  }).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : 'waitlist failed');
    return { status: 500, body: { error: 'internal' } };
  });
  return json(out.status, out.body, 'headers' in out ? out.headers : undefined);
}

const getOnly =
  (fn: (url: URL) => Promise<HttpResponse>): RouteHandler =>
  (req, url) =>
    req.method === 'GET' ? fn(url) : Promise.resolve(json(405, { error: 'method' }));

const postOnly =
  (fn: (req: IncomingMessage) => Promise<HttpResponse>): RouteHandler =>
  (req) =>
    req.method === 'POST' ? fn(req) : Promise.resolve(json(405, { error: 'method' }));

const routes: Record<string, RouteHandler> = {
  '/': getOnly(async () => html(200, landing)),
  '/buy': getOnly(async () => html(200, renderBuyHtml())),
  '/payments/toss/fail': getOnly(async (url) =>
    html(200, renderFailHtml(url.searchParams.get('code') ?? 'FAIL', url.searchParams.get('message') ?? '')),
  ),
  '/payments/toss/success': getOnly(handleTossSuccess),
  '/payments/toss/order': postOnly(handleTossOrder),
  '/webhooks/payment': postOnly(handlePaymentWebhook),
  '/waitlist': handleWaitlistRoute,
  '/waitlist/count': handleWaitlistRoute,
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const handler = routes[url.pathname] ?? postOnly(handleDiscordInteraction);
  const out = await handler(req, url);
  if (out.kind === 'html') {
    res.writeHead(out.status, { 'content-type': 'text/html; charset=utf-8', ...HTML_SECURITY_HEADERS }).end(out.html);
    return;
  }
  if (out.status === 204) {
    res.writeHead(204, out.headers).end();
    return;
  }
  res.writeHead(out.status, { 'content-type': 'application/json', ...out.headers }).end(JSON.stringify(out.body));
}).listen(Number(process.env.PORT ?? 8080), () => console.log(`issuer :${process.env.PORT ?? 8080}`));
