// 테스트 전용: 서로 연결되는 두 방 host(가짜 전송로로 서로의 HTTP에 닿음). 파일마다 afterAll(closeLinkRigs).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, type LinkDto, type LinkInviteResultDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { expect } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import type { LinkTransport } from './link-transport.ts';
import { loadOrCreateRoomKey, type RoomKey } from './room-key.ts';
import { createMemoryStore, type Store } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const WF_GRAPH = {
  '1': { class_type: 'CLIPTextEncode', inputs: { text: 'landscape' } },
  '2': { class_type: 'KSampler', inputs: { steps: 20, cfg: 7, seed: 1 } },
  '9': { class_type: 'SaveImage', inputs: { images: ['2', 0], filename_prefix: 'out' } },
};

export interface RoomHost {
  host: Awaited<ReturnType<typeof startTestHost>>;
  store: Store;
  engines: ReturnType<typeof createEngineRegistry>;
  key: RoomKey;
  keyPath: string;
  url: string;
  transport: LinkTransport;
}

const dirs: string[] = [];
export function closeLinkRigs() {
  closeTestHosts();
  while (dirs.length) rmSync(dirs.pop() ?? '', { recursive: true, force: true });
}

export async function setupPair(opts: { now?: () => number; enginesA?: readonly ComfyPort[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-link-'));
  dirs.push(dir);
  const now = opts.now ?? Date.now;
  const keyA = await loadOrCreateRoomKey(join(dir, 'a-room-key.json'));
  const keyB = await loadOrCreateRoomKey(join(dir, 'b-room-key.json'));
  const urlA = 'https://room-a.tail.ts.net';
  const urlB = 'https://room-b.tail.ts.net';
  const hosts = new Map<string, Awaited<ReturnType<typeof startTestHost>>>();

  const transport: LinkTransport = async (endpoint, req) => {
    const target = hosts.get(endpoint.url);
    if (!target) return { status: 503, json: { code: 'link.unreachable' } };
    const res = await fetch(`${target.base}${req.path}`, {
      method: req.method,
      ...(req.headers ? { headers: req.headers } : {}),
      ...(req.body !== undefined ? { body: req.body } : {}),
    });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('json')) return { status: res.status, json: undefined, bytes };
    let json: unknown;
    try {
      json = bytes.length ? JSON.parse(Buffer.from(bytes).toString('utf8')) : undefined;
    } catch {
      json = undefined;
    }
    return { status: res.status, json, bytes };
  };

  const storeA = createMemoryStore();
  const storeB = createMemoryStore();
  const engA = createFakeComfy('eng-a', { workflows: { 'scenery.json': WF_GRAPH } });
  const enginesA = createEngineRegistry(opts.enginesA ? [...opts.enginesA] : [engA]);
  const enginesB = createEngineRegistry([]);

  const hostA = await startTestHost(
    {
      now,
      engines: enginesA,
      roomKey: async () => keyA,
      linkTransport: transport,
      remote: async () => ({ tailscale: 'running', url: urlA }),
    },
    storeA,
  );
  const hostB = await startTestHost(
    {
      now,
      engines: enginesB,
      roomKey: async () => keyB,
      linkTransport: transport,
      remote: async () => ({ tailscale: 'running', url: urlB }),
    },
    storeB,
  );
  hosts.set(urlA, hostA);
  hosts.set(urlB, hostB);

  await hostA.json(API.shareEnabled, 'PUT', { enabled: true });
  await hostB.json(API.shareEnabled, 'PUT', { enabled: true });

  return {
    a: {
      host: hostA,
      store: storeA,
      engines: enginesA,
      key: keyA,
      keyPath: join(dir, 'a-room-key.json'),
      url: urlA,
      transport,
    } as RoomHost,
    b: {
      host: hostB,
      store: storeB,
      engines: enginesB,
      key: keyB,
      keyPath: join(dir, 'b-room-key.json'),
      url: urlB,
      transport,
    } as RoomHost,
  };
}

export async function createPendingLink(a: RoomHost, b: RoomHost) {
  const invRes = await a.host.json(API.shareLinkInvites, 'POST', {});
  const { code } = (await invRes.json()) as LinkInviteResultDto;
  const joinRes = await b.host.json(API.shareLinks, 'POST', { code });
  expect(joinRes.status).toBe(201);
  const linkB = (await joinRes.json()) as LinkDto;
  const listA = (await (await fetch(`${a.host.base}${API.shareLinks}`)).json()) as LinkDto[];
  const linkA = listA[0];
  if (!linkA) throw new Error('expected pending link on host A');
  return { code, linkA, linkB };
}

export async function createActiveLink(a: RoomHost, b: RoomHost) {
  const pair = await createPendingLink(a, b);
  await fetch(`${a.host.base}${apiPath(API.shareLinkApproval, { id: pair.linkA.id })}`, { method: 'PUT' });
  await fetch(`${b.host.base}${API.shareLinks}`);
  return pair;
}

export async function publishScenery(a: RoomHost, linkId: string) {
  const wfId = 'custom-scenery';
  a.store.customs.save({
    id: wfId,
    name: '풍경',
    workflow: 'eng-a:scenery.json',
    values: {},
    exposed: ['1.text'],
    createdAt: Date.now(),
  });
  await a.host.json(API.sharePublished, 'PUT', { customIds: [wfId] });
  await a.host.json(apiPath(API.shareLinkPublished, { id: linkId }), 'PUT', { customIds: [wfId] });
  return wfId;
}
