import { mkdtempSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { b64u, isRoomToken, roomIdFromToken } from '../../../packages/contracts/src/e2e.ts';
import { connectE2e, type E2eTunnel } from '../../../packages/contracts/src/e2e-client.ts';
import { type RunningRelayServer, startRelayServer } from '../../../scripts/dev/relay-server.ts';
import { defaultLinkTransport } from './link-transport.ts';
import { bootRelay, RELAY_URL_DEFAULT, relaySettings } from './relay-boot.ts';
import type { RelayConnection } from './relay-client.ts';

const feature = await loadFeature('apps/host/features/RELAY-001.feature');
const enc = new TextEncoder();
const dec = new TextDecoder();

interface Rig {
  relay: RunningRelayServer;
  host: RelayConnection;
  target: Server;
  room: string;
  key: string;
  phoneUrl: string;
  close(): Promise<void>;
}

async function rig(tunnelMaxMs?: number): Promise<Rig> {
  const target = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => res.end(`${req.method}:${req.url}:${req.headers['x-forwarded-for']}:${Buffer.concat(chunks)}`));
  });
  await new Promise<void>((r) => target.listen(0, '127.0.0.1', r));
  const relay = await startRelayServer({ recordSeen: true, ...(tunnelMaxMs ? { tunnelMaxMs } : {}) });
  // 실제 기동 경로: 등록 없이 데이터 폴더에 스스로 만든 토큰으로 붙는다(RELAY-001 10·11).
  const boot = await bootRelay({ BITTEN_RELAY_URL: relay.wsUrl }, mkdtempSync(`${tmpdir()}/relay-`));
  if (!boot) throw new Error('relay boot off');
  const host = boot.start((target.address() as AddressInfo).port, { initialBackoffMs: 10 });
  await host.waitForOpen();
  const pair = boot.pair;
  const token = boot.roomToken;
  const room = await roomIdFromToken(token);
  return {
    relay,
    host,
    target,
    room,
    key: pair.key,
    phoneUrl: `${relay.wsUrl}/r/${room}/e2e`,
    async close() {
      host.close();
      await relay.close();
      await new Promise<void>((r) => target.close(() => r()));
    },
  };
}

const get = async (t: E2eTunnel, path: string, body?: string) => {
  const res = await t.request({
    method: body ? 'POST' : 'GET',
    path,
    headers: [],
    ...(body ? { body: enc.encode(body) } : {}),
  });
  return { status: res.status, text: res.body ? dec.decode(res.body) : '' };
};

const tunnelCloseCode = (url: string) =>
  new Promise<number>((resolve) => new WebSocket(url).addEventListener('close', (e) => resolve(e.code)));

describeFeature(feature, ({ Scenario }) => {
  Scenario('종단간 터널로 요청과 응답이 왕복한다', ({ Given, When, Then }) => {
    let r: Rig;
    let out = { status: 0, text: '' };
    Given('PC와 중계가 연결되어 있다', async () => {
      r = await rig();
    });
    When('폰이 QR의 키로 터널을 열고 요청을 보내면', async () => {
      const t = await connectE2e(r.phoneUrl, r.key);
      out = await get(t, '/hello?x=1', 'ping');
      t.close();
    });
    Then('PC의 응답이 그대로 돌아오고 원격 표시 헤더가 붙는다', async () => {
      expect(out).toEqual({ status: 200, text: 'POST:/hello?x=1:relay:ping' });
      await r.close();
    });
  });

  Scenario('중계는 암호문만 본다', ({ Given, When, Then }) => {
    let r: Rig;
    const secret = 'super-secret-prompt-7731';
    Given('PC와 중계가 연결되어 있다', async () => {
      r = await rig();
    });
    When('폰이 비밀 문구가 담긴 요청을 보내면', async () => {
      const t = await connectE2e(r.phoneUrl, r.key);
      expect((await get(t, `/api/${secret}`, secret)).text).toContain(secret);
      t.close();
    });
    Then('중계가 본 바이트 어디에도 비밀 문구가 없다', async () => {
      const all = Buffer.concat(r.relay.seen).toString('latin1');
      expect(r.relay.seen.length).toBeGreaterThan(1);
      expect(all).not.toContain(secret);
      expect(all).not.toContain('/api/');
      await r.close();
    });
  });

  Scenario('QR 키가 틀린 폰은 터널을 열지 못한다', ({ Given, When, Then }) => {
    let r: Rig;
    let failed = false;
    Given('PC와 중계가 연결되어 있다', async () => {
      r = await rig();
    });
    When('다른 psk로 터널을 열면', async () => {
      const [pub] = r.key.split('.');
      const wrong = `${pub}.${b64u.encode(new Uint8Array(32).fill(7))}`;
      failed = await connectE2e(r.phoneUrl, wrong).then(
        () => false,
        () => true,
      );
    });
    Then('연결이 실패한다', async () => {
      expect(failed).toBe(true);
      await r.close();
    });
  });

  Scenario('주소에 보이는 방 ID로는 PC 행세를 못 한다', ({ Given, When, Then }) => {
    let r: Rig;
    let codes: number[] = [];
    Given('PC와 중계가 연결되어 있다', async () => {
      r = await rig();
    });
    When('방 ID나 틀린 토큰으로 PC 터널을 열면', async () => {
      codes = await Promise.all([
        tunnelCloseCode(`${r.relay.wsUrl}/tunnel?room=${r.room}`),
        tunnelCloseCode(`${r.relay.wsUrl}/tunnel?room=wrong`),
      ]);
    });
    Then('터널이 권한 오류 코드 4401로 닫힌다', async () => {
      expect(codes).toEqual([4401, 4401]);
      await r.close();
    });
  });

  Scenario('터널이 교체되면 PC가 다시 붙고 폰이 새로 연결된다', ({ Given, When, Then }) => {
    let r: Rig;
    Given('짧은 수명의 PC 터널이 연결되어 있다', async () => {
      r = await rig(80);
    });
    When('중계가 터널을 회전시켜 닫으면', async () => {
      expect(await r.host.waitForClose()).toBe(1012);
      await new Promise((res) => setTimeout(res, 40));
    });
    Then('PC가 다시 붙고 새 폰 터널로 요청이 처리된다', async () => {
      const t = await connectE2e(r.phoneUrl, r.key);
      expect((await get(t, '/again')).status).toBe(200);
      t.close();
      await r.close();
    });
  });

  Scenario('방 연결 호출은 상대 방 중계의 종단간 채널로 오간다(SHARE-018 15)', ({ Given, When, Then }) => {
    let r: Rig;
    let got: { status: number; bytes?: Uint8Array | undefined };
    Given('PC와 중계가 연결되어 있다', async () => {
      r = await rig();
    });
    When('다른 방이 relay 도달 주소로 연결 호출을 보내면', async () => {
      const [key = '', psk = ''] = r.key.split('.');
      const http = r.relay.wsUrl.replace(/^ws/, 'http');
      got = await defaultLinkTransport(
        { kind: 'relay', url: `${http}/r/${r.room}`, key, psk },
        {
          method: 'POST',
          path: '/api/link/requests',
          headers: { 'content-type': 'application/json' },
          body: '{"a":1}',
        },
      );
    });
    Then('같은 채널로 응답을 받고 PC에는 원격 요청으로 닿는다', async () => {
      expect(got.status).toBe(200);
      expect(dec.decode(got.bytes)).toBe('POST:/api/link/requests:relay:{"a":1}');
      await r.close();
    });
  });

  Scenario('호스터는 설치·등록 없이 제품 중계에 붙는다', ({ Given, When, Then }) => {
    let dir = '';
    let first: ReturnType<typeof relaySettings>;
    Given('데이터 폴더가 빈 새 PC가 있다', () => {
      dir = mkdtempSync(`${tmpdir()}/relay-new-`);
    });
    When('host가 중계 설정 없이 기동하면', () => {
      first = relaySettings({}, `${dir}/relay-token`);
    });
    Then('스스로 만든 방 토큰으로 제품 중계에 붙고 다시 켜도 같은 방이다', () => {
      expect(first?.url).toBe(RELAY_URL_DEFAULT);
      expect(isRoomToken(first?.token ?? '')).toBe(true);
      expect(statSync(`${dir}/relay-token`).mode & 0o777).toBe(0o600);
      expect(relaySettings({}, `${dir}/relay-token`)?.token).toBe(first?.token);
    });
  });
});
