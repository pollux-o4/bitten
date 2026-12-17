import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { startRelayServer } from '../../../scripts/dev/relay-server.ts';
import { connectRelay } from './relay-client.ts';

async function startLoopbackHost(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<{ server: Server; port: number }> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address() as AddressInfo;
  return { server, port: addr.port };
}

describe('RELAY-001 host relay client & ws tunnel', () => {
  const closers: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (closers.length > 0) {
      const close = closers.pop();
      if (close) await close();
    }
  });

  it('relay_001_client_returns_503_when_concurrency_limit_exceeded', async () => {
    let releaseFirst: (() => void) | undefined;
    const firstEntered = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let finishFirst: (() => void) | undefined;
    const firstHold = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });

    const { server, port } = await startLoopbackHost((_req, res) => {
      releaseFirst?.();
      void firstHold.then(() => {
        res.statusCode = 200;
        res.end('done');
      });
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const relay = await startRelayServer({ roomTokens: ['room-3'], maxConcurrent: 4 });
    closers.push(() => relay.close());

    const conn = connectRelay(relay.wsUrl, 'room-3', port, { maxConcurrent: 1 });
    closers.push(() => {
      finishFirst?.();
      conn.close();
    });
    await conn.waitForOpen();

    const firstPromise = fetch(`${relay.httpUrl}/r/room-3/slow`);
    await firstEntered;

    const secondResponse = await fetch(`${relay.httpUrl}/r/room-3/fast`);
    expect(secondResponse.status).toBe(503);

    finishFirst?.();
    const firstResponse = await firstPromise;
    expect(firstResponse.status).toBe(200);
  });
});
