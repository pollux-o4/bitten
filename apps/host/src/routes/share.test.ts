import { API } from '@bitten/contracts';
import { afterAll, describe, expect, it } from 'vitest';
import { createMemoryStore } from '../store.ts';
import { closeTestHosts, startTestHost } from '../test-host.ts';

afterAll(closeTestHosts);

const cookieHeader = (res: Response) => {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(';')[0] ?? '';
};

describe('share_001_routes', () => {
  it('share_016_owner_pairing_issue_and_claim', async () => {
    const host = await startTestHost();

    // Local owner can issue pairing code
    const issuedRes = await fetch(`${host.base}${API.ownerPairings}`, { method: 'POST' });
    expect(issuedRes.status).toBe(201);
    const issued = (await issuedRes.json()) as { code: string };
    expect(issued.code).toBeTruthy();

    // Invalid code returns 401
    const wrongCode = (issued.code[0] === 'A' ? 'B' : 'A') + issued.code.slice(1);
    const bad = await host.json(API.ownerDevices, 'POST', { code: wrongCode });
    expect(bad.status).toBe(401);

    // Valid code returns 201 + owner cookie
    const ok = await host.json(API.ownerDevices, 'POST', { code: issued.code });
    expect(ok.status).toBe(201);
    const ownerCookie = cookieHeader(ok);
    expect(ok.headers.get('set-cookie')).toContain('Max-Age=31536000');

    // Remote (forwarded) owner cookie cannot issue pairing code -> 403
    const denied = await fetch(`${host.base}${API.ownerPairings}`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.1', cookie: ownerCookie },
    });
    expect(denied.status).toBe(403);
  });

  it('share_001_owner_controls_and_manifest', async () => {
    const host = await startTestHost();

    expect((await fetch(`${host.base}${API.share}`)).status).toBe(200);
    expect((await host.json(API.shareEnabled, 'PUT', { enabled: true })).status).toBe(204);
    expect((await host.json(API.shareMemberAssist, 'PUT', { enabled: true })).status).toBe(204);
    expect((await host.json(API.shareTag, 'PUT', { tag: 'lab' })).status).toBe(204);
    expect((await host.json(API.shareDeviceLink, 'PUT', { url: '' })).status).toBe(204);
    expect((await host.json(API.sharePublished, 'PUT', { customIds: [] })).status).toBe(204);

    // Invalid JSON on invite returns 400
    const badInvite = await fetch(`${host.base}${API.shareInvites}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    expect(badInvite.status).toBe(400);

    // Empty body invite succeeds
    const inviteRes = await fetch(`${host.base}${API.shareInvites}`, { method: 'POST' });
    expect(inviteRes.status).toBe(200);

    // App manifest has private cache-control
    const manifestRes = await fetch(`${host.base}${API.appManifest}`);
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('share_001_member_session_and_endpoints', async () => {
    const store = createMemoryStore();
    const host = await startTestHost({}, store);

    // Unauthenticated member route returns 401
    expect((await fetch(`${host.base}${API.memberMe}`)).status).toBe(401);

    // Enable share, create invite, and join
    await host.json(API.shareEnabled, 'PUT', { enabled: true });
    const invite = (await (await fetch(`${host.base}${API.shareInvites}`, { method: 'POST' })).json()) as {
      code: string;
    };
    const joinRes = await host.json(API.shareJoin, 'POST', { code: invite.code, name: 'alice' });
    expect(joinRes.status).toBe(200);
    expect(await joinRes.json()).toEqual({ name: 'alice' });
    const cookie = cookieHeader(joinRes);
    expect(cookie).toContain('=');

    const member = store.shareMembers.list()[0];
    if (!member) throw new Error('expected member');
    // Owner per-member controls
    expect((await host.json(API.shareMemberAssistOf.replace(':id', member.id), 'POST', { enabled: true })).status).toBe(
      204,
    );
    expect((await host.json(API.sharePause.replace(':id', member.id), 'POST', { paused: false })).status).toBe(204);
    expect((await host.json(API.shareQuota.replace(':id', member.id), 'PUT', { maxRuns: 10, per: 'day' })).status).toBe(
      204,
    );

    // Authenticated member GET endpoints
    const mGet = (path: string) => fetch(`${host.base}${path}`, { headers: { cookie } });
    expect((await mGet(API.memberMe)).status).toBe(200);
    expect((await mGet(API.memberAssist)).status).toBe(200);
    expect((await mGet(API.memberWorkflows)).status).toBe(200);
    expect((await mGet(API.memberJobs)).status).toBe(200);
    expect((await mGet(API.memberEngines)).status).toBe(200);
    expect((await mGet(API.memberShelf)).status).toBe(200);

    // Unowned job/asset/settings return 404
    expect((await mGet(API.memberJobPreview.replace(':id', 'other'))).status).toBe(404);
    expect((await mGet(API.memberJobSettings.replace(':id', 'other'))).status).toBe(404);
    expect((await mGet(API.memberAssetFile.replace(':id', 'other'))).status).toBe(404);
    expect(
      (
        await fetch(`${host.base}${API.memberJobCancel.replace(':id', 'other')}`, {
          method: 'POST',
          headers: { cookie },
        })
      ).status,
    ).toBe(404);

    // Owned sealed settings & asset file return 200
    const jobId = 'job-1';
    const assetId = 'asset-1';
    store.saveJob({
      id: jobId,
      engine: 'e1',
      workflow: 'wf1',
      promptId: 'p1',
      prompt: '',
      model: '',
      aspect: '1:1',
      width: 512,
      height: 512,
      seed: 1,
      status: 'done',
      progress: 1,
      createdAt: 1,
      assetIds: [assetId],
    });
    store.shareMembers.save({ ...member, jobs: [jobId] });
    store.sealed.save({ id: jobId, data: Buffer.from('cfg').toString('base64url'), createdAt: 1 });
    store.sealed.save({
      id: assetId,
      data: Buffer.from('img').toString('base64url'),
      createdAt: 1,
    });

    const settingsRes = await mGet(API.memberJobSettings.replace(':id', jobId));
    expect(settingsRes.status).toBe(200);
    expect(await settingsRes.text()).toBe('cfg');

    const assetRes = await mGet(API.memberAssetFile.replace(':id', assetId));
    expect(assetRes.status).toBe(200);
    expect(await assetRes.text()).toBe('img');

    // Shelf act (trash & purge)
    const shelfRes = await fetch(`${host.base}${API.memberShelfActs}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ act: 'trash', ids: [assetId] }),
    });
    expect(shelfRes.status).toBe(200);

    // Sign out clears session cookie
    const outRes = await fetch(`${host.base}${API.memberSessionCurrent}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(outRes.status).toBe(204);
    expect(outRes.headers.get('set-cookie')).toContain('Max-Age=0');

    // Kick member
    expect((await fetch(`${host.base}${API.shareKick.replace(':id', member.id)}`, { method: 'POST' })).status).toBe(
      204,
    );
  });
});
