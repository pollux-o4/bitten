import type { AddressInfo } from 'node:net';
import { HealthDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

const app = createApp().listen(0, '127.0.0.1');
afterAll(() => app.close());

describe('GET /api/health', () => {
  it('contracts 스키마에 맞는 응답을 준다', async () => {
    const { port } = app.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(v.is(HealthDto, await res.json())).toBe(true);
  });
});
