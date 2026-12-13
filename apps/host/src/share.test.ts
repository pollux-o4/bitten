// SHARE-001 · ADR-0016 위협 표: 행 하나 = 테스트 하나(이름이 표의 검사 칸과 같다).
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import type { RemoteDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { ownerFrom } from './remote.ts';
import { createMemoryStore } from './store.ts';

const GRAPH = {
  '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'base.safetensors' } },
  '6': { class_type: 'CLIPTextEncode', inputs: { clip: ['4', 1], text: '고양이' } },
  '3': { class_type: 'KSampler', inputs: { model: ['4', 0], positive: ['6', 0], seed: 1, steps: 20, cfg: 7 } },
  '9': { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'x' } },
};

const sealKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

function engine(): ComfyPort {
  const base = createFakeComfy('a');
  return {
    ...base,
    workflowFiles: async () => [{ path: 'portrait.json', size: 10, modified: 1 }],
    readWorkflow: async () => GRAPH,
    interpret: async (wf) => ({ notes: [], widgets: {}, shape: [], special: [], prompt: wf as never }),
  };
}

async function start(remote: RemoteDto = { tailscale: 'running' }) {
  const store = createMemoryStore();
  let t = 1_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const net = { remote };
  const server = createApp({
    engines: createEngineRegistry([engine()]),
    store,
    now: clock.now,
    remote: async () => net.remote,
    ownerLogin: async () => 'owner@example.com',
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
  /** 제공자: 프롬프트만 공개한 커스텀 하나를 공개 목록에 올린다. */
  const publish = async () => {
    const res = await call('POST', '/api/customs', { workflow: 'a:portrait.json', name: '인물', exposed: ['6.text'] });
    const { id } = (await res.json()) as { id: string };
    await call('PUT', '/api/share/published', { customIds: [id] });
    return id;
  };
  const enable = (enabled = true) => call('PUT', '/api/share/enabled', { enabled });
  await enable();
  const invite = async () => ((await (await call('POST', '/api/share/invites')).json()) as { code: string }).code;
  /** 참여자 세션 쿠키를 받아 그 사람으로 부르는 함수. */
  const join = async (name = '민지', origin = 'friend@example') => {
    const res = await call(
      'POST',
      '/api/share/memberships',
      { code: await invite(), name, sealKey },
      { 'x-forwarded-for': origin },
    );
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const as = (method: string, path: string, body?: unknown) => call(method, path, body, { cookie });
    return { res, cookie, as };
  };
  return { store, clock, net, base, call, enable, publish, invite, join };
}

describe('SHARE-001 함께 쓰기 1차 host', () => {
  it('share_001_invite_single_use: 코드 하나 = 계정 하나, 동시 요청도 성공 1건, 만료는 410', async () => {
    const h = await start();
    const code = await h.invite();
    const tries = await Promise.all(
      [1, 2, 3].map((i) =>
        h.call('POST', '/api/share/memberships', { code, name: `n${i}` }, { 'x-forwarded-for': `o${i}` }),
      ),
    );
    expect(tries.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const late = await h.invite();
    h.clock.advance(24 * 3_600_000);
    expect((await h.call('POST', '/api/share/memberships', { code: late, name: 'x' })).status).toBe(410);
  });

  it('share_001_invite_hash_only: 저장소·감사 기록 어디에도 코드 평문이 없다', async () => {
    const h = await start();
    const code = await h.invite();
    expect(code.length).toBeGreaterThanOrEqual(22); // 16바이트 base64url
    const saved = JSON.stringify([h.store.shareInvites.list(), h.store.shareAudit.list()]);
    expect(saved).not.toContain(code);
    expect(h.store.shareInvites.list()[0]?.id).toMatch(/^[0-9a-f]{64}$/);
  });

  it('share_001_invite_rate_limit: 출발지별 분당 5회 초과는 429, 다른 출발지는 영향 없음', async () => {
    const h = await start();
    const bad = (o: string) =>
      h.call('POST', '/api/share/memberships', { code: 'guess', name: 'x' }, { 'x-forwarded-for': o });
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await bad('attacker')).status);
    expect(codes).toEqual([410, 410, 410, 410, 410, 429]);
    expect((await bad('other')).status).toBe(410);
    h.clock.advance(60_000);
    expect((await bad('attacker')).status).toBe(410);
  });

  it('share_001_rejects_graph_fields: 그래프·class_type·모델 경로·숨은 키는 400, 제공자 고정값은 그대로', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    const graph = { workflowId: id, values: { '6.text': 'a' }, graph: GRAPH };
    expect((await m.as('POST', '/api/member/runs', graph)).status).toBe(400);
    const model = { workflowId: id, values: { '6.text': 'a', '4.ckpt_name': '../../evil.safetensors' } };
    expect((await m.as('POST', '/api/member/runs', model)).status).toBe(400);
    const nested = { workflowId: id, values: { '6.text': { class_type: 'Exec' } } };
    expect((await m.as('POST', '/api/member/runs', nested)).status).toBe(400);
    expect(h.store.listJobs()).toEqual([]);
  });

  it('share_001_audit_without_prompt: 초대·참여·생성·내보내기가 남고 프롬프트 원문은 없다', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    expect(
      (await m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': '비밀 프롬프트' } })).status,
    ).toBe(200);
    const member = h.store.shareMembers.list()[0]?.id ?? '';
    await h.call('POST', `/api/share/members/${member}/removal`);
    const audit = h.store.shareAudit.list();
    expect(new Set(audit.map((a) => a.kind))).toEqual(new Set(['enable', 'publish', 'invite', 'join', 'run', 'kick']));
    expect(JSON.stringify(audit)).not.toContain('비밀 프롬프트');
  });

  it('share_001_member_scope: 작업·결과는 내 것만, 남의 결과는 404', async () => {
    const h = await start();
    const id = await h.publish();
    const a = await h.join('가', 'o1');
    const b = await h.join('나', 'o2');
    const ran = (await (
      await a.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'a' } })
    ).json()) as Array<{ id: string }>;
    await b.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'b' } });
    const mine = (await (await a.as('GET', '/api/member/jobs')).json()) as Array<{ id: string }>;
    expect(mine.map((j) => j.id)).toEqual(ran.map((j) => j.id));
    expect((await a.as('GET', '/api/member/assets/someone-else/file')).status).toBe(404);
    expect((await a.as('GET', '/api/member/workflows')).status).toBe(200);
  });

  it('share_001_member_forbidden_routes: 비밀 폴더·설정·모델 설치·엔진·작업 목록은 403', async () => {
    const h = await start();
    const m = await h.join();
    for (const [method, path] of [
      ['GET', '/api/vault'],
      ['GET', '/api/assets'],
      ['GET', '/api/jobs'],
      ['GET', '/api/engines'],
      ['POST', '/api/share/invites'],
      ['GET', '/api/events'],
      ['POST', '/api/engines/a/model-downloads'],
      ['GET', '/api/workflows'],
    ] as const)
      expect((await m.as(method, path)).status, `${method} ${path}`).toBe(403);
    // 참여자 경로는 참여자 세션 없이는 401.
    expect((await h.call('GET', '/api/member/workflows')).status).toBe(401);
  });

  it('share_001_body_limits: 문자열 4KB·본문 32KB 상한', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    const long = { workflowId: id, values: { '6.text': 'a'.repeat(4 * 1024 + 1) } };
    expect((await m.as('POST', '/api/member/runs', long)).status).toBe(400);
    const huge = JSON.stringify({ workflowId: id, values: { '6.text': 'a' }, pad: 'x'.repeat(33 * 1024) });
    expect((await m.as('POST', '/api/member/runs', huge)).status).toBe(413);
  });

  it('share_001_queue_cap: 참여자별 대기 2건, 잠시 멈춘 사람·함께 쓰기 끔은 503', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    const run = () => m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'a' } });
    expect([(await run()).status, (await run()).status, (await run()).status]).toEqual([200, 200, 429]);
    const other = await h.join('나', 'o2');
    expect((await other.as('POST', '/api/member/runs', { workflowId: id, values: {} })).status).toBe(200);
    const otherId = h.store.shareMembers.list().find((x) => x.name === '나')?.id ?? '';
    await h.call('POST', `/api/share/members/${otherId}/suspension`, { paused: true });
    expect((await other.as('POST', '/api/member/runs', { workflowId: id, values: {} })).status).toBe(503);
    await h.call('POST', `/api/share/members/${otherId}/suspension`, { paused: false });
    await h.enable(false);
    expect((await other.as('POST', '/api/member/runs', { workflowId: id, values: {} })).status).toBe(503);
    expect((await h.call('POST', '/api/share/invites')).status).toBe(503);
  });

  it('lic_003_invite: 구독이 끝나면 새 초대·참여자 새 생성은 402, 참여자 결과 조회는 그대로', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    expect((await m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'a' } })).status).toBe(200);
    await h.call('PUT', '/api/plan', { dev: { tier: 'free', paywall: 'on' } });
    expect((await h.call('POST', '/api/share/invites')).status).toBe(402);
    expect((await m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'a' } })).status).toBe(402);
    const jobs = await m.as('GET', '/api/member/jobs');
    expect(jobs.status).toBe(200);
    expect(((await jobs.json()) as unknown[]).length).toBe(1);
  });

  it('share_001_no_upload: 참여자의 이미지 업로드는 415', async () => {
    const h = await start();
    const m = await h.join();
    // 제공자에게는 받아지는 진짜 PNG(1×1): 거절 사유가 형식이 아니라 참여자라서임을 확인한다.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const upload = (headers: Record<string, string>) =>
      fetch(`${h.base}/api/uploads`, { method: 'POST', body: png, headers });
    expect((await upload({})).status).toBe(200);
    expect((await upload({ cookie: m.cookie })).status).toBe(415);
  });

  it('share_001_off_when_funnel: funnel이 켜져 있으면 초대·참여 모두 503, 끄면 다시 된다', async () => {
    const h = await start({ tailscale: 'running', funnel: true });
    expect((await h.call('POST', '/api/share/invites')).status).toBe(503);
    expect(((await (await h.call('GET', '/api/share')).json()) as { off?: string }).off).toBe('funnel');
    h.net.remote = { tailscale: 'running' };
    const code = await h.invite();
    h.net.remote = { tailscale: 'running', funnel: true };
    expect((await h.call('POST', '/api/share/memberships', { code, name: 'x' })).status).toBe(503);
  });

  it('share_001_kick_revokes: 내보내면 대기 작업 취소, 그 세션은 이후 401', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    await m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': 'a' } });
    const member = h.store.shareMembers.list()[0]?.id ?? '';
    expect((await h.call('POST', `/api/share/members/${member}/removal`)).status).toBe(204);
    expect(h.store.listJobs().map((j) => j.status)).toEqual(['canceled']);
    expect((await m.as('GET', '/api/member/workflows')).status).toBe(401);
    expect((await m.as('GET', '/api/vault')).status).toBe(401);
  });

  it('share_001_owner_by_tailnet_login: 쿠키 없는 원격 요청은 주인 로그인만 제공자, 나머지는 참여만', async () => {
    const h = await start();
    // fetch는 Host를 못 바꾼다: serve를 거친 표시(X-Forwarded-For)로 원격 요청을 흉내 낸다.
    const via = (login?: string) => ({
      'x-forwarded-for': '100.64.0.9',
      ...(login ? { 'tailscale-user-login': login } : {}),
    });
    expect((await h.call('GET', '/api/share', undefined, via('owner@example.com'))).status).toBe(200);
    expect((await h.call('GET', '/api/share', undefined, via('friend@example.com'))).status).toBe(401);
    expect((await h.call('GET', '/api/vault', undefined, via())).status).toBe(401);
    const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
    expect(
      (await h.call('POST', '/api/share/memberships', { code, name: '민지' }, via('friend@example.com'))).status,
    ).toBe(200);
    expect(ownerFrom({ BackendState: 'Running', Self: { UserID: 7 }, User: { '7': { LoginName: 'o@x' } } })).toBe(
      'o@x',
    );
  });
});
