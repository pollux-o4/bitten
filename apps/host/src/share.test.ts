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

// 위협 하나당 HTTP 매핑 1건(ADR-0016 표). 1회용 409·내보낸 세션 401·주인 판정은 SHARE-001.feature가 잰다.
describe('SHARE-001 함께 쓰기 1차 host', () => {
  it('share_001_invite_guard: 코드는 해시로만 저장, 24시간 뒤 410, 출발지별 분당 5회 초과는 429', async () => {
    const h = await start();
    const code = await h.invite();
    expect(code.length).toBeGreaterThanOrEqual(22); // 16바이트 base64url
    const saved = JSON.stringify([h.store.shareInvites.list(), h.store.shareAudit.list()]);
    expect(saved).not.toContain(code);
    expect(h.store.shareInvites.list()[0]?.id).toMatch(/^[0-9a-f]{64}$/);
    h.clock.advance(24 * 3_600_000);
    expect((await h.call('POST', '/api/share/memberships', { code, name: 'x' })).status).toBe(410);
    const bad = (o: string) =>
      h.call('POST', '/api/share/memberships', { code: 'guess', name: 'x' }, { 'x-forwarded-for': o });
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await bad('attacker')).status);
    expect(codes).toEqual([410, 410, 410, 410, 410, 429]);
    expect((await bad('other')).status).toBe(410);
    h.clock.advance(60_000);
    expect((await bad('attacker')).status).toBe(410);
  });

  it('share_001_invite_options: 기한·인원 선택, 범위 밖 400, 기존 단일 usedBy 호환', async () => {
    const h = await start();
    // 범위 밖 값은 400
    for (const bad of [{ ttlMin: 9 }, { ttlMin: 10_081 }, { maxUses: 0 }, { maxUses: 21 }, { extra: 1 }]) {
      expect((await h.call('POST', '/api/share/invites', bad)).status).toBe(400);
    }
    // 1시간·3회 초대
    const res = await h.call('POST', '/api/share/invites', { ttlMin: 60, maxUses: 3 });
    expect(res.status).toBe(200);
    const inv = (await res.json()) as { code: string; expiresAt: number; maxUses: number; uses: number };
    expect(inv.maxUses).toBe(3);
    expect(inv.uses).toBe(0);
    expect(inv.expiresAt).toBe(h.clock.now() + 60 * 60_000);
    for (let i = 0; i < 3; i++) {
      expect(
        (
          await h.call(
            'POST',
            '/api/share/memberships',
            { code: inv.code, name: `친구${i}` },
            { 'x-forwarded-for': `f${i}` },
          )
        ).status,
      ).toBe(200);
    }
    expect(
      (await h.call('POST', '/api/share/memberships', { code: inv.code, name: '친구3' }, { 'x-forwarded-for': 'f3' }))
        .status,
    ).toBe(409);
    // 1시간 만료
    const shortRes = await h.call('POST', '/api/share/invites', { ttlMin: 60, maxUses: 5 });
    const shortInv = (await shortRes.json()) as { code: string };
    h.clock.advance(60 * 60_000);
    expect((await h.call('POST', '/api/share/memberships', { code: shortInv.code, name: '늦음' })).status).toBe(410);
    // 기존 단일 문자열 usedBy 레코드도 409로 막힘
    const legacyCode = await h.invite();
    const rec = h.store.shareInvites.list().find((r) => r.expiresAt > h.clock.now());
    if (rec) h.store.shareInvites.save({ ...rec, usedBy: 'legacy-member' });
    expect((await h.call('POST', '/api/share/memberships', { code: legacyCode, name: '재사용' })).status).toBe(409);
  });

  it('share_001_input_guard: 그래프·모델 경로·숨은 키 400, 문자열 4KB·본문 32KB 상한, 업로드 415', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    for (const values of [
      { '6.text': 'a', '4.ckpt_name': '../../evil.safetensors' },
      { '6.text': { class_type: 'Exec' } },
    ])
      expect((await m.as('POST', '/api/member/runs', { workflowId: id, values })).status).toBe(400);
    const graph = { workflowId: id, values: { '6.text': 'a' }, graph: GRAPH };
    expect((await m.as('POST', '/api/member/runs', graph)).status).toBe(400);
    const long = { workflowId: id, values: { '6.text': 'a'.repeat(4 * 1024 + 1) } };
    expect((await m.as('POST', '/api/member/runs', long)).status).toBe(400);
    const huge = JSON.stringify({ workflowId: id, values: { '6.text': 'a' }, pad: 'x'.repeat(33 * 1024) });
    expect((await m.as('POST', '/api/member/runs', huge)).status).toBe(413);
    expect(h.store.listJobs()).toEqual([]);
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

  it('share_001_audit_and_kick: 감사 기록에 프롬프트 원문이 없고, 내보내면 대기 작업 취소(세션 401은 SHARE-001 시나리오)', async () => {
    const h = await start();
    const id = await h.publish();
    const m = await h.join();
    expect(
      (await m.as('POST', '/api/member/runs', { workflowId: id, values: { '6.text': '비밀 프롬프트' } })).status,
    ).toBe(200);
    const member = h.store.shareMembers.list()[0]?.id ?? '';
    expect((await h.call('POST', `/api/share/members/${member}/removal`)).status).toBe(204);
    expect(h.store.listJobs().map((j) => j.status)).toEqual(['canceled']);
    const audit = h.store.shareAudit.list();
    expect(new Set(audit.map((a) => a.kind))).toEqual(new Set(['enable', 'publish', 'invite', 'join', 'run', 'kick']));
    expect(JSON.stringify(audit)).not.toContain('비밀 프롬프트');
  });

  it('share_001_rejoin_stale_cookie: 내보낸 세션 쿠키가 남은 기기도 새 초대로 다시 참여, 참여자 경로는 그대로 401', async () => {
    const h = await start();
    const old = await h.join('민지');
    const member = h.store.shareMembers.list()[0]?.id ?? '';
    await h.call('POST', `/api/share/members/${member}/removal`);
    expect((await old.as('GET', '/api/member/me')).status).toBe(401);
    const again = await h.call(
      'POST',
      '/api/share/memberships',
      { code: await h.invite(), name: '민지2', sealKey },
      {
        cookie: old.cookie,
        'x-forwarded-for': 'friend@example',
      },
    );
    expect(again.status).toBe(200);
    expect(again.headers.get('set-cookie')).toContain('bitten-member=');
  });

  it('share_001_member_scope: 내 작업·결과만, 남의 결과 404, 허용 목록 밖 403, 원격 손님 401', async () => {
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
      expect((await a.as(method, path)).status, `${method} ${path}`).toBe(403);
    expect((await h.call('GET', '/api/member/workflows')).status).toBe(401);
    // fetch는 Host를 못 바꾼다: serve를 거친 표시(X-Forwarded-For)로 원격 요청을 흉내 낸다.
    const via = (login: string) => ({ 'x-forwarded-for': '100.64.0.9', 'tailscale-user-login': login });
    expect((await h.call('GET', '/api/share', undefined, via('owner@example.com'))).status).toBe(200);
    expect((await h.call('GET', '/api/share', undefined, via('friend@example.com'))).status).toBe(401);
    expect(ownerFrom({ BackendState: 'Running', Self: { UserID: 7 }, User: { '7': { LoginName: 'o@x' } } })).toBe(
      'o@x',
    );
  });

  it('share_001_queue_cap: 참여자별 대기 2건, 잠시 멈춘 사람·함께 쓰기 끔·funnel 켜짐은 503', async () => {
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
    const code = await h.invite();
    h.net.remote = { tailscale: 'running', funnel: true };
    expect((await h.call('POST', '/api/share/invites')).status).toBe(503);
    expect((await h.call('POST', '/api/share/memberships', { code, name: 'x' })).status).toBe(503);
    expect(((await (await h.call('GET', '/api/share')).json()) as { off?: string }).off).toBe('funnel');
    h.net.remote = { tailscale: 'running' };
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

  it('share_014_device_link: 기기 공유 링크 저장·지움·400·주인 아닌 요청 거부', async () => {
    const h = await start();
    const link = 'https://login.tailscale.com/admin/invite/abc123';
    expect((await h.call('PUT', '/api/share/device-link', { url: link })).status).toBe(204);
    expect(((await (await h.call('GET', '/api/share')).json()) as { deviceLink?: string }).deviceLink).toBe(link);

    // 잘못된 링크는 400(기존 값 유지)
    expect((await h.call('PUT', '/api/share/device-link', { url: 'https://evil.example/invite/abc' })).status).toBe(
      400,
    );
    expect(((await (await h.call('GET', '/api/share')).json()) as { deviceLink?: string }).deviceLink).toBe(link);

    // 빈 문자열로 지우면 필드 제거
    expect((await h.call('PUT', '/api/share/device-link', { url: '   ' })).status).toBe(204);
    expect('deviceLink' in ((await (await h.call('GET', '/api/share')).json()) as Record<string, unknown>)).toBe(false);

    // 주인 아닌 요청 거부(참여자 403, 원격 손님 401)
    const m = await h.join();
    expect((await m.as('PUT', '/api/share/device-link', { url: link })).status).toBe(403);
    expect(
      (
        await h.call(
          'PUT',
          '/api/share/device-link',
          { url: link },
          { 'x-forwarded-for': '100.64.0.9', 'tailscale-user-login': 'friend@example.com' },
        )
      ).status,
    ).toBe(401);
  });
});
