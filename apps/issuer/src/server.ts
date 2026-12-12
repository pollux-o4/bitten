// ISS-001 진입점: Cloud Run(또는 로컬)의 HTTP 서버. 설정은 환경 변수만(CFG-001), 토큰·키는 로그에 남기지 않는다.
import { createServer } from 'node:http';
import { firestoreRateStore } from './firestore.ts';
import { createInteractionHandler } from './interaction.ts';
import { createIssuer, memoryRateStore } from './issue.ts';

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 필요`);
  return value;
};
const projectId = process.env.FIRESTORE_PROJECT; // 비우면 메모리(로컬 시험용, 재시작 시 횟수 초기화)
const issue = createIssuer({
  privateKeyPem: env('BITTEN_ISSUER_KEY'),
  roleId: env('DISCORD_ROLE_ID'),
  store: projectId ? firestoreRateStore({ projectId }) : memoryRateStore(),
});
const handle = createInteractionHandler({
  publicKeyHex: env('DISCORD_PUBLIC_KEY'),
  guildId: env('DISCORD_GUILD_ID'),
  issue,
});

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const out =
    req.method === 'POST'
      ? await handle({
          body: Buffer.concat(chunks).toString('utf8'),
          signature: String(req.headers['x-signature-ed25519'] ?? ''),
          timestamp: String(req.headers['x-signature-timestamp'] ?? ''),
        }).catch((err: unknown) => {
          console.error(err instanceof Error ? err.message : 'issue failed');
          return { status: 500, body: { error: 'internal' } };
        })
      : { status: 405, body: { error: 'method' } };
  res.writeHead(out.status, { 'content-type': 'application/json' }).end(JSON.stringify(out.body));
}).listen(Number(process.env.PORT ?? 8080), () => console.log(`issuer :${process.env.PORT ?? 8080}`));
