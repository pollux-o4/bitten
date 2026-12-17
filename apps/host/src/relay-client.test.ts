import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createInMemoryRelayPair, createRelayServer } from '../../../scripts/dev/relay-server.ts';
import { createRelayClient } from './relay-client.ts';

async function startLoopbackHost(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<{ server: Server; origin: string }> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address() as AddressInfo;
  return { server, origin: `http://127.0.0.1:${addr.port}` };
}

describe('RELAY-001 host relay client', () => {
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

    const { server, origin } = await startLoopbackHost((req, res) => {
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

    const { serverStream, clientStream } = createInMemoryRelayPair();
    const relayServer = createRelayServer(serverStream);
    const relayClient = createRelayClient(clientStream, { targetOrigin: origin });
    closers.push(() => {
      relayClient.close();
      relayServer.close();
    });

    const response = await relayServer.forward({
      method: 'POST',
      path: '/api/echo',
      headers: [
        ['content-type', 'text/plain'],
        ['cookie', 'bitten_session=token123'],
        ['connection', 'keep-alive'],
        ['proxy-authorization', 'Basic secret'],
      ],
      body: new TextEncoder().encode('hello-relay'),
    });

    expect(response.status).toBe(201);
    expect(seenCookie).toBe('bitten_session=token123');
    expect(seenProxyAuth).toBeUndefined();
    expect(seenBody).toBe('hello-relay');
    expect(new TextDecoder().decode(response.body)).toBe(JSON.stringify({ ok: true, echo: 'hello-relay' }));
  });

  it('relay_001_client_marks_request_as_remote_with_x_forwarded_for', async () => {
    let seenForwardedFor: string | string[] | undefined;

    const { server, origin } = await startLoopbackHost((req, res) => {
      seenForwardedFor = req.headers['x-forwarded-for'];
      res.statusCode = 200;
      res.end('ok');
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const { serverStream, clientStream } = createInMemoryRelayPair();
    const relayServer = createRelayServer(serverStream);
    const relayClient = createRelayClient(clientStream, {
      targetOrigin: origin,
      forwardedFor: '203.0.113.10',
    });
    closers.push(() => {
      relayClient.close();
      relayServer.close();
    });

    const response = await relayServer.forward({
      method: 'GET',
      path: '/api/whoami',
      headers: [],
    });

    expect(response.status).toBe(200);
    expect(seenForwardedFor).toBe('203.0.113.10');
  });

  it('relay_001_client_returns_503_when_concurrency_limit_exceeded', async () => {
    let releaseFirst: (() => void) | undefined;
    const firstEntered = new Promise<void>((resolve) => {
      // resolved when first request reaches loopback server
      releaseFirst = resolve;
    });
    let finishFirst: (() => void) | undefined;
    const firstHold = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });

    const { server, origin } = await startLoopbackHost((_req, res) => {
      releaseFirst?.();
      void firstHold.then(() => {
        res.statusCode = 200;
        res.end('done');
      });
    });
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const { serverStream, clientStream } = createInMemoryRelayPair();
    const relayServer = createRelayServer(serverStream, { maxConcurrent: 4 });
    const relayClient = createRelayClient(clientStream, {
      targetOrigin: origin,
      maxConcurrent: 1,
    });
    closers.push(() => {
      finishFirst?.();
      relayClient.close();
      relayServer.close();
    });

    const firstPromise = relayServer.forward({ method: 'GET', path: '/slow', headers: [] });
    await firstEntered;

    const secondResponse = await relayServer.forward({ method: 'GET', path: '/fast', headers: [] });
    expect(secondResponse.status).toBe(503);

    finishFirst?.();
    const firstResponse = await firstPromise;
    expect(firstResponse.status).toBe(200);
    expect(relayClient.pending()).toBe(0);
  });
});
