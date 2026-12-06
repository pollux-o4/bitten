// 로컬 데몬 HTTP 경계. 응답은 contracts 스키마로 만든다.
import { createServer, type Server } from 'node:http';
import type { HealthDto } from '@bitten/contracts';

export function createApp(): Server {
  return createServer((req, res) => {
    if (req.url === '/api/health') {
      const body: HealthDto = { ok: true, engine: 'down' };
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      return;
    }
    res.writeHead(404).end();
  });
}
