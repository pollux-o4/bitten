// RELAY-001 폰 쪽 터널: 서비스 워커와 시험이 같이 쓴다. 요청 하나 = 암호화된 req 프레임 하나.
import { type E2eChannel, initiate, parsePairKey } from './e2e.ts';
import { decodeFrame, encodeFrame, type RelayHeader } from './relay.ts';

export interface TunnelRequest {
  method: string;
  path: string;
  headers: RelayHeader[];
  body?: Uint8Array;
}
export interface TunnelResponse {
  status: number;
  headers: RelayHeader[];
  body?: Uint8Array;
}
export interface E2eTunnel {
  request(req: TunnelRequest): Promise<TunnelResponse>;
  close(): void;
}

type Socket = Pick<WebSocket, 'send' | 'close' | 'addEventListener' | 'binaryType'>;

type Waiters = Map<number, (res: TunnelResponse) => void>;

function deliver(waiters: Waiters, plain: Uint8Array): void {
  const frame = decodeFrame(plain);
  if ('error' in frame || frame.t !== 'res') return;
  waiters.get(frame.id)?.({
    status: frame.status,
    headers: frame.headers,
    ...(frame.body ? { body: frame.body } : {}),
  });
  waiters.delete(frame.id);
}

export async function connectE2e(
  wsUrl: string,
  pairKey: string,
  open: (url: string) => Socket = (url) => new WebSocket(url),
): Promise<E2eTunnel> {
  const key = parsePairKey(pairKey);
  if (!key) throw new Error('bad pair key');
  const hs = await initiate(key.hostPublic, key.psk);
  const ws = open(wsUrl); // 이벤트를 놓치지 않게 await 없이 바로 아래에서 구독한다
  ws.binaryType = 'arraybuffer';
  const waiters: Waiters = new Map();
  let channel: E2eChannel | undefined;
  let inbox = Promise.resolve();

  const ch = await new Promise<E2eChannel>((resolve, reject) => {
    async function onBytes(bytes: Uint8Array): Promise<void> {
      if (channel) {
        const plain = await channel.open(bytes);
        return plain ? deliver(waiters, plain) : ws.close();
      }
      channel = (await hs.finish(bytes)) ?? undefined;
      return channel ? resolve(channel) : ws.close();
    }
    ws.addEventListener('open', () => ws.send(hs.hello));
    ws.addEventListener('close', () => {
      reject(new Error('closed'));
      for (const done of waiters.values()) done({ status: 502, headers: [] });
      waiters.clear();
    });
    // 복호화는 순번이 맞아야 하므로 도착 순서대로 처리한다.
    ws.addEventListener('message', (event) => {
      const bytes = new Uint8Array(event.data as ArrayBuffer);
      inbox = inbox.then(() => onBytes(bytes));
    });
  });
  let nextId = 1;
  let outbox = Promise.resolve();
  return {
    request(req) {
      const id = nextId++;
      const done = new Promise<TunnelResponse>((resolve) => waiters.set(id, resolve));
      outbox = outbox.then(async () => ws.send(await ch.seal(encodeFrame({ t: 'req', id, ...req }))));
      return done;
    },
    close: () => ws.close(),
  };
}
