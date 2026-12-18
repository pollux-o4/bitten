// 테스트 전용: 메모리 저장소로 진짜 HTTP host를 띄운다(가짜 엔진·GPU 없음). 파일마다 afterAll(closeTestHosts).
import type { AddressInfo } from 'node:net';
import { PROTOBUF_TYPE, type Wire } from '@bitten/contracts/wire';
import { createApp } from './app.ts';
import type { HostDeps } from './deps.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore, type Store } from './store.ts';

const open: Array<() => void> = [];
export const closeTestHosts = () => {
  while (open.length) open.pop()?.();
};

export async function startTestHost(deps: Partial<HostDeps> = {}, store: Store = createMemoryStore()) {
  const server = createApp({ engines: createEngineRegistry([]), store, gpuUtil: async () => undefined, ...deps });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  open.push(() => {
    server.close();
    store.close();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const json = (path: string, method: string, body: unknown) =>
    fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const wire = <T>(path: string, w: Wire<T>, dto: T) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': PROTOBUF_TYPE },
      body: Buffer.from(w.encode(dto)),
    });
  return { base, json, wire };
}
