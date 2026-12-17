// ISS-001 진입점: Cloud Run(또는 로컬)의 HTTP 서버. 설정은 환경 변수만(CFG-001), 토큰·키는 로그에 남기지 않는다.
import { createServer, type IncomingMessage } from 'node:http';
import { firestoreRateStore } from './firestore.ts';
import { createInteractionHandler } from './interaction.ts';
import { createIssuer, memoryRateStore } from './issue.ts';
import { createPaymentWebhookHandler } from './payment-webhook.ts';

const MAX_WEBHOOK_BYTES = 64 * 1024;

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

createServer(async (req, res) => {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  let out: { status: number; body: unknown };
  if (req.method !== 'POST') {
    out = { status: 405, body: { error: 'method' } };
  } else if (pathname === '/webhooks/payment') {
    const rawBody = await readBody(req, MAX_WEBHOOK_BYTES);
    out =
      rawBody === null
        ? { status: 413, body: { error: 'payload-too-large' } }
        : await handlePayment({
            rawBody,
            signature: String(req.headers[paymentHeader] ?? ''),
          }).catch((err: unknown) => {
            console.error(err instanceof Error ? err.message : 'webhook failed');
            return { status: 500, body: { error: 'internal' } };
          });
  } else {
    const body = (await readBody(req)) ?? '';
    out = await handle({
      body,
      signature: String(req.headers['x-signature-ed25519'] ?? ''),
      timestamp: String(req.headers['x-signature-timestamp'] ?? ''),
    }).catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : 'issue failed');
      return { status: 500, body: { error: 'internal' } };
    });
  }
  res.writeHead(out.status, { 'content-type': 'application/json' }).end(JSON.stringify(out.body));
}).listen(Number(process.env.PORT ?? 8080), () => console.log(`issuer :${process.env.PORT ?? 8080}`));
