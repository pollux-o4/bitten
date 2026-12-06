// 로컬 데몬 HTTP 경계. 라우팅은 표(Map) 조회 O(1), 핸들러는 주입받은 의존성만 쓴다(DIP).
import { createServer, type Server } from 'node:http';
import type { HealthDto } from '@bitten/contracts';

type EngineState = HealthDto['engine'];

/** 호스트가 바깥(엔진·저장소)에 요구하는 것. 테스트는 가짜를 넣는다. */
export interface HostDeps {
  engineState(): EngineState;
}

type Json = HealthDto;
type Handler = (deps: HostDeps) => Json | Promise<Json>;
type RouteKey = `${'GET' | 'POST'} ${string}`;

/** 라우트 표(Command). 새 엔드포인트는 여기에 한 줄을 더한다(OCP). */
const routes = new Map<RouteKey, Handler>([['GET /api/health', (d) => ({ ok: true, engine: d.engineState() })]]);

export function createApp(deps: HostDeps): Server {
  return createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const handler = routes.get(`${req.method ?? 'GET'} ${path}` as RouteKey);
    if (!handler) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = await handler(deps);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    } catch (err) {
      console.error(err);
      res.writeHead(500).end();
    }
  });
}
