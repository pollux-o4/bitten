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

  it('relay_001_client_roundtrip_forwards_request_and_strips_hop_headers', async () => {
    let seenCookie: string | undefined;
    let seenProxyAuth: string | undefined;
    let seenBody = '';

    const { server, port } = await startLoopbackHost((req, res) => {
      seenCookie = req.headers.cookie;
      seenProxyAuth = req.headers['proxy-authorization'];
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        seenBody = Buffer.concat(chunks).toString('utf-8');
        res.statusCode = 201;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ ok: true, echo: seenBody }));
      });
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const relay = await startRelayServer({ roomTokens: ['room-1'] });
    closers.push(() => relay.close());

    const conn = connectRelay(relay.wsUrl, 'room-1', port);
    closers.push(() => conn.close());
    await conn.waitForOpen();

    const response = await fetch(`${relay.httpUrl}/r/room-1/api/echo`, {
      method: 'POST',
      headers: {
        'content-type': 'text/plain',
        cookie: 'bitten_session=token123',
        'proxy-authorization': 'Basic secret',
      },
      body: 'hello-relay',
    });

    expect(response.status).toBe(201);
    expect(seenCookie).toBe('bitten_session=token123');
    expect(seenProxyAuth).toBeUndefined();
    expect(seenBody).toBe('hello-relay');
    expect(await response.json()).toEqual({ ok: true, echo: 'hello-relay' });
  });

  it('relay_001_client_marks_request_as_remote_with_x_forwarded_for', async () => {
    let seenForwardedFor: string | string[] | undefined;

    const { server, port } = await startLoopbackHost((req, res) => {
      seenForwardedFor = req.headers['x-forwarded-for'];
      res.statusCode = 200;
      res.end('ok');
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const relay = await startRelayServer({ roomTokens: ['room-2'] });
    closers.push(() => relay.close());

    const conn = connectRelay(relay.wsUrl, 'room-2', port, { forwardedFor: '203.0.113.10' });
    closers.push(() => conn.close());
    await conn.waitForOpen();

    const response = await fetch(`${relay.httpUrl}/r/room-2/api/whoami`);
    expect(response.status).toBe(200);
    expect(seenForwardedFor).toBe('203.0.113.10');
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

  it('relay_001_tunnel_roundtrip_over_loopback_ws', async () => {
    let seenUrl = '';
    const { server, port } = await startLoopbackHost((req, res) => {
      seenUrl = req.url ?? '';
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ path: seenUrl, via: req.headers['x-forwarded-for'] }));
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const relay = await startRelayServer({ roomTokens: ['alpha-room'] });
    closers.push(() => relay.close());

    const conn = connectRelay(relay.wsUrl, 'alpha-room', port);
    closers.push(() => conn.close());
    await conn.waitForOpen();

    const res = await fetch(`${relay.httpUrl}/r/alpha-room/api/x?q=1`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path: '/api/x?q=1', via: 'relay' });
  });

  it('relay_001_tunnel_rejects_invalid_room_token', async () => {
    const relay = await startRelayServer({ roomTokens: ['valid-room'] });
    closers.push(() => relay.close());

    const conn = connectRelay(relay.wsUrl, 'wrong-room', 1);
    closers.push(() => conn.close());

    const closeCode = await conn.waitForClose();
    expect(closeCode).toBe(4401);

    const res = await fetch(`${relay.httpUrl}/r/wrong-room/api/x`);
    expect(res.status).toBe(502);
  });
  it('relay_001_tunnel_room_cookie_serves_app_shell_paths', async () => {
    const { server, port } = await startLoopbackHost((req, res) => res.end(req.url ?? ''));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const relay = await startRelayServer({ roomTokens: ['shell-room'] });
    closers.push(() => relay.close());
    const conn = connectRelay(relay.wsUrl, 'shell-room', port);
    closers.push(() => conn.close());
    await conn.waitForOpen();

    const entry = await fetch(`${relay.httpUrl}/r/shell-room/`, { redirect: 'manual' });
    expect(entry.status).toBe(302);
    const cookie = (entry.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const asset = await fetch(`${relay.httpUrl}/assets/app.js`, { headers: { cookie } });
    expect(await asset.text()).toBe('/assets/app.js');
  });
  it('relay_001_tunnel_rotates_and_host_reconnects', async () => {
    const { server, port } = await startLoopbackHost((_req, res) => res.end('ok'));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const relay = await startRelayServer({ roomTokens: ['rot-room'], tunnelMaxMs: 50 });
    closers.push(() => relay.close());
    const conn = connectRelay(relay.wsUrl, 'rot-room', port, { initialBackoffMs: 10 });
    closers.push(() => conn.close());
    expect(await conn.waitForClose()).toBe(1012);
    await new Promise((r) => setTimeout(r, 40));
    expect((await fetch(`${relay.httpUrl}/r/rot-room/x`)).status).toBe(200);
  });
});
