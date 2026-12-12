// MCP-001 HTTP 전송: POST /mcp 한 곳. 인증·헤더 검사 → JSON-RPC 처리기. 도구는 같은 host 라우트를 HTTP로 부른다.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError } from '../errors.ts';
import { isDirectLoopback } from '../http/guard.ts';
import { readJson } from '../http/route.ts';
import { authorizeMcp } from './auth.ts';
import { createMcpHandler, isSupportedVersion } from './handler.ts';

const ACCEPT = /application\/json|\*\/\*|application\/\*/;
const rpcError = (code: number, message: string) => ({ jsonrpc: '2.0', id: null, error: { code, message } });

/** 도구 호출 → 자기 host 라우트 HTTP 호출(검증·오류 판정을 다시 구현하지 않는다). */
const selfCall =
  (base: () => string) =>
  async (method: string, path: string, body: unknown): Promise<{ status: number; json: unknown }> => {
    const init: RequestInit =
      body === undefined
        ? { method }
        : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await fetch(`${base()}${path}`, init);
    const text = await res.text();
    try {
      return { status: res.status, json: text ? JSON.parse(text) : null };
    } catch {
      return { status: res.status, json: { text } };
    }
  };

export function createMcpTransport(opts: { token: string; selfBase: () => string }) {
  const mcp = createMcpHandler({ version: '0.0.0', call: selfCall(opts.selfBase) });

  /** 브라우저 요청(Origin 있음)은 거부한다 — 웹 페이지가 loopback MCP를 부르는 우회를 막는다. */
  const admit = (req: IncomingMessage): number => {
    if (req.method !== 'POST') return 405;
    if (req.headers.origin) return 403;
    const remote = isDirectLoopback(req) ? req.socket.remoteAddress : undefined;
    const auth = authorizeMcp({
      ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}),
      ...(remote ? { remoteAddress: remote } : {}),
      ...(opts.token ? { token: opts.token } : {}),
    });
    if (auth !== 200) return auth;
    return ACCEPT.test(req.headers.accept ?? '*/*') ? 200 : 406;
  };

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = (status: number, body?: unknown) => {
      const headers: Record<string, string> = status === 405 ? { allow: 'POST' } : {};
      if (body === undefined) res.writeHead(status, headers).end();
      else res.writeHead(status, { ...headers, 'content-type': 'application/json' }).end(JSON.stringify(body));
    };
    try {
      const status = admit(req);
      if (status !== 200) return send(status);
      const version = req.headers['mcp-protocol-version'];
      if (typeof version === 'string' && !isSupportedVersion(version))
        return send(400, rpcError(-32600, 'Unsupported protocol version'));
      let message: unknown;
      try {
        message = await readJson(req);
      } catch (err) {
        if (err instanceof HttpError && err.status === 413) return send(413);
        return send(400, rpcError(-32700, 'Parse error'));
      }
      const reply = await mcp(message);
      send(reply === undefined ? 202 : 200, reply);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) send(500);
    }
  };
}
