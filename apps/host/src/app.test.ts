import type { AddressInfo } from 'node:net';
import { HealthDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

const app = createApp({ engineState: () => 'up' }).listen(0, '127.0.0.1');
afterAll(() => app.close());
const url = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;

describe('host routes', () => {
  it('GET /api/health는 주입된 엔진 상태를 contracts 형식으로 준다', async () => {
    const body = await (await fetch(url('/api/health?x=1'))).json();
    expect(v.parse(HealthDto, body)).toEqual({ ok: true, engine: 'up' });
  });

  it('없는 경로·메서드는 404', async () => {
    expect((await fetch(url('/api/nope'))).status).toBe(404);
    expect((await fetch(url('/api/health'), { method: 'POST' })).status).toBe(404);
  });
});
