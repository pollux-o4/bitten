import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type RunningRelayServer, startRelayServer } from '../../../scripts/dev/relay-server.ts';
import { connectRelay, type RelayConnection } from './relay-client.ts';

const feature = await loadFeature('apps/host/features/RELAY-001.feature');

async function startTargetServer(
  handler: (req: IncomingMessage, body: Buffer) => { status: number; body: string },
): Promise<{ port: number; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const result = handler(req, Buffer.concat(chunks));
      res.statusCode = result.status;
      res.end(result.body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    port,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('릴레이를 통해 HTTP 요청과 응답이 왕복한다', ({ Given, When, Then }) => {
    let target: Awaited<ReturnType<typeof startTargetServer>>;
    let relay: RunningRelayServer;
    let client: RelayConnection;
    let resText = '';
    let resStatus = 0;

    Given('로컬 대상 서버와 릴레이 서버가 실행 중이다', async () => {
      target = await startTargetServer((req, body) => ({
        status: 200,
        body: `${req.method}:${req.url}:${body.toString('utf8')}`,
      }));
      relay = await startRelayServer({ roomTokens: ['room-1'] });
    });

    When('올바른 방 토큰으로 릴레이 클라이언트를 연결하고 요청을 보내면', async () => {
      client = connectRelay(relay.wsUrl, 'room-1', target.port);
      await client.waitForOpen();
      const res = await fetch(`${relay.httpUrl}/r/room-1/hello`, { method: 'POST', body: 'ping' });
      resStatus = res.status;
      resText = await res.text();
    });

    Then('로컬 서버의 응답이 릴레이를 통해 그대로 돌아온다', async () => {
      expect(resStatus).toBe(200);
      expect(resText).toBe('POST:/hello:ping');
      client.close();
      await relay.close();
      await target.close();
    });
  });

  Scenario('틀린 방 토큰으로 터널을 열면 거절된다', ({ Given, When, Then }) => {
    let relay: RunningRelayServer;
    let closeCode = 0;

    Given('릴레이 서버가 허용된 방 토큰으로 실행 중이다', async () => {
      relay = await startRelayServer({ roomTokens: ['valid-room'] });
    });

    When('틀린 방 토큰으로 릴레이 클라이언트를 연결하면', async () => {
      const client = connectRelay(relay.wsUrl, 'wrong-room', 9999);
      closeCode = await client.waitForClose();
      client.close();
    });

    Then('터널이 권한 오류 코드 4401로 닫힌다', async () => {
      expect(closeCode).toBe(4401);
      await relay.close();
    });
  });

  Scenario('릴레이를 거친 요청에는 원격 표시 헤더가 붙는다', ({ Given, When, Then }) => {
    let target: Awaited<ReturnType<typeof startTargetServer>>;
    let relay: RunningRelayServer;
    let client: RelayConnection;
    let seenHeader: string | string[] | undefined;

    Given('로컬 대상 서버와 릴레이 서버가 실행 중이다', async () => {
      target = await startTargetServer((req) => {
        seenHeader = req.headers['x-forwarded-for'];
        return { status: 200, body: 'ok' };
      });
      relay = await startRelayServer({ roomTokens: ['room-h'] });
      client = connectRelay(relay.wsUrl, 'room-h', target.port, { forwardedFor: '203.0.113.9' });
      await client.waitForOpen();
    });

    When('릴레이를 통해 요청을 전달하면', async () => {
      await fetch(`${relay.httpUrl}/r/room-h/check`);
    });

    Then('로컬 서버가 x-forwarded-for 헤더를 받는다', async () => {
      expect(seenHeader).toBe('203.0.113.9');
      client.close();
      await relay.close();
      await target.close();
    });
  });

  Scenario('방 주소 첫 방문 시 쿠키를 설정하고 이후 절대 경로로 입장한다', ({ Given, When, Then }) => {
    let target: Awaited<ReturnType<typeof startTargetServer>>;
    let relay: RunningRelayServer;
    let client: RelayConnection;
    let firstStatus = 0;
    let setCookie = '';
    let secondBody = '';

    Given('릴레이 서버와 클라이언트가 방에 연결되어 있다', async () => {
      target = await startTargetServer((req) => ({ status: 200, body: req.url ?? '' }));
      relay = await startRelayServer({ roomTokens: ['room-c'] });
      client = connectRelay(relay.wsUrl, 'room-c', target.port);
      await client.waitForOpen();
    });

    When('방 루트 경로로 방문한 뒤 쿠키를 실어 API 경로를 요청하면', async () => {
      const first = await fetch(`${relay.httpUrl}/r/room-c/`, { redirect: 'manual' });
      firstStatus = first.status;
      setCookie = first.headers.get('set-cookie') ?? '';
      const cookiePair = setCookie.split(';')[0] ?? '';
      const second = await fetch(`${relay.httpUrl}/api/ping`, { headers: { cookie: cookiePair } });
      secondBody = await second.text();
    });

    Then('첫 방문은 쿠키와 함께 리다이렉트되고 이후 요청은 방으로 전달된다', async () => {
      expect(firstStatus).toBe(302);
      expect(setCookie).toContain('bitten_relay_room=room-c');
      expect(secondBody).toBe('/api/ping');
      client.close();
      await relay.close();
      await target.close();
    });
  });

  Scenario('터널이 교체되면 클라이언트가 재연결한다', ({ Given, When, Then }) => {
    let target: Awaited<ReturnType<typeof startTargetServer>>;
    let relay: RunningRelayServer;
    let client: RelayConnection;
    let afterRotateBody = '';

    Given('짧은 수명의 터널이 연결되어 있다', async () => {
      target = await startTargetServer(() => ({ status: 200, body: 'alive' }));
      relay = await startRelayServer({ roomTokens: ['room-rot'], tunnelMaxMs: 60 });
      client = connectRelay(relay.wsUrl, 'room-rot', target.port, {
        initialBackoffMs: 20,
        maxBackoffMs: 50,
      });
      await client.waitForOpen();
    });

    When('서버가 터널을 회전시켜 닫으면', async () => {
      const code = await client.waitForClose();
      expect(code).toBe(1012);
      await new Promise((r) => setTimeout(r, 120));
      const res = await fetch(`${relay.httpUrl}/r/room-rot/after`);
      afterRotateBody = await res.text();
    });

    Then('클라이언트가 새 터널로 다시 연결해 요청을 처리한다', async () => {
      expect(afterRotateBody).toBe('alive');
      client.close();
      await relay.close();
      await target.close();
    });
  });
});
