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

const landing = readFileSync(new URL('./pages/landing.html', import.meta.url), 'utf8');

type HtmlResponse = { status: number; html: string };
type JsonResponse = { status: number; body?: unknown; headers?: Record<string, string> };

async function handleTossSuccess(url: URL): Promise<HtmlResponse> {
  const confirmed = await toss
    .confirmToss(fetch, tossSecret, {
      paymentKey: url.searchParams.get('paymentKey') ?? '',
      orderId: url.searchParams.get('orderId') ?? '',
      amount: Number(url.searchParams.get('amount') ?? '0'),
    })
    .catch(() => ({ ok: false as const, status: 500, error: 'internal' }));
  return confirmed.ok
    ? { status: 200, html: renderSuccessHtml(confirmed.token) }
    : { status: confirmed.status, html: renderFailHtml(confirmed.error, '결제 확인 실패') };
}

const getRoutes: Record<string, (url: URL) => Promise<HtmlResponse>> = {
  '/': async () => ({ status: 200, html: landing }),
  '/buy': async () => ({ status: 200, html: renderBuyHtml() }),
  '/payments/toss/fail': async (url) => ({
    status: 200,
    html: renderFailHtml(url.searchParams.get('code') ?? 'FAIL', url.searchParams.get('message') ?? ''),
  }),
  '/payments/toss/success': handleTossSuccess,
};

async function handleTossOrder(): Promise<JsonResponse> {
  if (!tossSecret || !tossClientKey) return { status: 503, body: { error: 'unconfigured' } };
  const order = await toss.createOrder('pro');
  return order.ok
    ? {
        status: 200,
        body: { orderId: order.orderId, amount: order.amount, orderName: order.orderName, clientKey: tossClientKey },
      }
    : { status: order.status, body: { error: order.error } };
}

async function handlePaymentWebhook(req: IncomingMessage): Promise<JsonResponse> {
  const rawBody = await readBody(req, MAX_WEBHOOK_BYTES);
  if (rawBody === null) return { status: 413, body: { error: 'payload-too-large' } };
  return handlePayment({ rawBody, signature: String(req.headers[paymentHeader] ?? '') }).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : 'webhook failed');
    return { status: 500, body: { error: 'internal' } };
  });
}

async function handleDiscordInteraction(req: IncomingMessage): Promise<JsonResponse> {
  const body = (await readBody(req)) ?? '';
  return handle({
    body,
    signature: String(req.headers['x-signature-ed25519'] ?? ''),
    timestamp: String(req.headers['x-signature-timestamp'] ?? ''),
  }).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : 'issue failed');
    return { status: 500, body: { error: 'internal' } };
  });
}

const postRoutes: Record<string, (req: IncomingMessage) => Promise<JsonResponse>> = {
  '/payments/toss/order': () => handleTossOrder(),
  '/webhooks/payment': handlePaymentWebhook,
};

async function handleWaitlistRoute(req: IncomingMessage, pathname: string): Promise<JsonResponse> {
  const rawBody = req.method === 'POST' ? await readBody(req, MAX_WAITLIST_BYTES) : '';
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')[0]
    ?.trim();
  return handleWaitlist({
    method: req.method ?? 'GET',
    pathname,
    rawBody,
    ip: forwarded || req.socket.remoteAddress || 'unknown',
    origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
  }).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : 'waitlist failed');
    return { status: 500, body: { error: 'internal' } };
  });
}

async function routeJson(req: IncomingMessage, pathname: string): Promise<JsonResponse> {
  if (pathname === '/waitlist' || pathname === '/waitlist/count') return handleWaitlistRoute(req, pathname);
  if (req.method !== 'POST') return { status: 405, body: { error: 'method' } };
  const route = postRoutes[pathname] ?? handleDiscordInteraction;
  return route(req);
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const htmlRoute = req.method === 'GET' ? getRoutes[url.pathname] : undefined;
  if (htmlRoute) {
    const page = await htmlRoute(url);
    res.writeHead(page.status, { 'content-type': 'text/html; charset=utf-8' }).end(page.html);
    return;
  }
  const out = await routeJson(req, url.pathname);
  if (out.status === 204) {
    res.writeHead(204, out.headers).end();
    return;
  }
  res.writeHead(out.status, { 'content-type': 'application/json', ...out.headers }).end(JSON.stringify(out.body));
}).listen(Number(process.env.PORT ?? 8080), () => console.log(`issuer :${process.env.PORT ?? 8080}`));
