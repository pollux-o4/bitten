// ISS-001 전송: Discord HTTP 상호작용(Interactions Endpoint). 상시 연결 없이 요청마다 깨어나는 서버리스용.
// 서명 확인 → PING 응답 → /license를 발급 핵심(issue.ts)에 넘기고 본인만 보이는 답으로 돌려준다.
import { createPublicKey, verify } from 'node:crypto';
import type { ClaimResult } from './issue.ts';

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex'); // 32바이트 원시 공개키 앞머리
const PING = 1;
const COMMAND = 2;
const PONG = 1;
const MESSAGE = 4;
const EPHEMERAL = 64;

export interface InteractionRequest {
  readonly body: string;
  readonly signature: string;
  readonly timestamp: string;
}
export interface InteractionResponse {
  readonly status: number;
  readonly body: unknown;
}
interface Interaction {
  type?: number;
  guild_id?: string;
  data?: { name?: string };
  member?: { user?: { id?: string }; roles?: string[] };
}

const REPLY: Record<'no-role' | 'rate', string> = {
  'no-role': 'Ko-fi 후원 역할이 확인되지 않음 · Ko-fi에서 Discord 역할을 받은 뒤 다시 시도',
  rate: '오늘 받을 수 있는 횟수(3회)를 다 씀 · 내일 다시 시도',
};
const contentFor = (r: ClaimResult) =>
  'token' in r
    ? `bitten 설정 › 이용에 붙여 넣기 (만료 ${new Date(r.expiresAt).toLocaleDateString('ko-KR')})\n\`\`\`\n${r.token}\n\`\`\``
    : REPLY[r.rejected];
const message = (content: string): InteractionResponse => ({
  status: 200,
  body: { type: MESSAGE, data: { content, flags: EPHEMERAL } },
});

export function createInteractionHandler({
  publicKeyHex,
  guildId,
  issue,
}: {
  publicKeyHex: string;
  guildId: string;
  issue: (req: { userId: string; roles: readonly string[] }) => Promise<ClaimResult>;
}) {
  const key = createPublicKey({
    key: Buffer.concat([SPKI_ED25519, Buffer.from(publicKeyHex, 'hex')]),
    format: 'der',
    type: 'spki',
  });
  const authentic = ({ body, signature, timestamp }: InteractionRequest) => {
    try {
      return verify(null, Buffer.from(timestamp + body), key, Buffer.from(signature, 'hex'));
    } catch {
      return false;
    }
  };

  return async (req: InteractionRequest): Promise<InteractionResponse> => {
    if (!authentic(req)) return { status: 401, body: { error: 'invalid request signature' } };
    const i = JSON.parse(req.body) as Interaction;
    if (i.type === PING) return { status: 200, body: { type: PONG } };
    const userId = i.member?.user?.id;
    if (i.type !== COMMAND || i.data?.name !== 'license' || i.guild_id !== guildId || !userId) {
      return { status: 400, body: { error: 'unsupported interaction' } };
    }
    return message(contentFor(await issue({ userId, roles: i.member?.roles ?? [] })));
  };
}
