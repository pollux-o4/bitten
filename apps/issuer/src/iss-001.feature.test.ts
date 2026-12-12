import { generateKeyPairSync, sign } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
// 왕복 검증: 발급한 토큰을 앱(host)의 실제 확인기로 읽는다(테스트 전용 import).
import { createLicenseVerifier } from '../../host/src/license.ts';
import { createInteractionHandler } from './interaction.ts';
import { type ClaimResult, createIssuer, memoryRateStore, TOKEN_MS } from './issue.ts';

// ISS-001 사례의 정본은 features/ISS-001.feature.
const feature = await loadFeature('apps/issuer/features/ISS-001.feature');
const DAY = 24 * 60 * 60 * 1000;
const keys = generateKeyPairSync('ed25519');
const privateKeyPem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const verify = createLicenseVerifier(keys.publicKey.export({ type: 'spki', format: 'pem' }).toString());
const ROLE = 'role-cowork';
const backer = { userId: '42', roles: ['everyone', ROLE] };
const issuerOf = (now?: () => number, store = memoryRateStore()) =>
  createIssuer({ privateKeyPem, roleId: ROLE, store, ...(now ? { now } : {}) });

// Discord 앱 키(Ed25519): 공개키는 개발자 포털이 hex로 준다.
const discord = generateKeyPairSync('ed25519');
const discordHex = discord.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
const GUILD = 'guild-1';
const signed = (payload: unknown, key = discord.privateKey) => {
  const body = JSON.stringify(payload);
  const timestamp = '1700000000';
  return { body, timestamp, signature: sign(null, Buffer.from(timestamp + body), key).toString('hex') };
};
const handlerOf = () => createInteractionHandler({ publicKeyHex: discordHex, guildId: GUILD, issue: issuerOf() });

describeFeature(feature, ({ Scenario }) => {
  Scenario('후원 역할이 있으면 앱이 받아 주는 토큰을 준다', ({ Given, When, Then }) => {
    const issue = issuerOf(() => 1_000);
    let got: ClaimResult;
    Given('후원 역할이 있는 Discord 사용자', () => {});
    When('라이선스를 요청하면', async () => {
      got = await issue(backer);
    });
    Then('받은 토큰은 앱의 확인기를 통과하고 35일 뒤에 만료된다', () => {
      if (!('token' in got)) throw new Error('발급 실패');
      expect(verify(got.token)).toEqual({
        ok: { plan: 'pro', holder: 'discord:42', issuedAt: 1_000, expiresAt: 1_000 + 35 * DAY },
      });
      expect(TOKEN_MS).toBe(35 * DAY);
    });
  });

  Scenario('후원 역할이 없으면 주지 않는다', ({ Given, When, Then }) => {
    const issue = issuerOf();
    let got: ClaimResult;
    Given('후원 역할이 없는 Discord 사용자', () => {});
    When('라이선스를 요청하면', async () => {
      got = await issue({ userId: '7', roles: ['everyone'] });
    });
    Then('"no-role"로 거절한다', () => expect(got).toEqual({ rejected: 'no-role' }));
  });

  Scenario('같은 사람은 하루 세 번까지', ({ Given, When, Then }) => {
    let t = 0;
    const issue = issuerOf(() => t);
    const results: ClaimResult[] = [];
    Given('후원 역할이 있는 Discord 사용자', () => {});
    When('하루에 네 번 요청하면', async () => {
      for (let i = 0; i < 4; i++) results.push(await issue(backer));
    });
    Then('네 번째는 "rate"로 거절하고 다음 날은 다시 받는다', async () => {
      expect(results.map((r) => 'token' in r)).toEqual([true, true, true, false]);
      expect(results[3]).toEqual({ rejected: 'rate' });
      t = DAY;
      expect('token' in (await issue(backer))).toBe(true);
    });
  });

  Scenario('발급 서버를 다시 시작해도 횟수가 이어진다', ({ Given, When, Then }) => {
    const store = memoryRateStore(); // 운영에서는 Firestore — 인스턴스 밖에 남는 저장소
    let got: ClaimResult;
    Given('오늘 세 번 받은 사용자', async () => {
      const first = issuerOf(() => 0, store);
      for (let i = 0; i < 3; i++) await first(backer);
    });
    When('발급 서버가 다시 시작된 뒤 요청하면', async () => {
      got = await issuerOf(() => 1, store)(backer);
    });
    Then('"rate"로 거절한다', () => expect(got).toEqual({ rejected: 'rate' }));
  });

  Scenario('Discord 서명이 맞지 않는 요청은 거부한다', ({ Given, When, Then }) => {
    let req: ReturnType<typeof signed>;
    let status = 0;
    Given('Discord 키로 서명하지 않은 요청', () => {
      req = signed({ type: 1 }, generateKeyPairSync('ed25519').privateKey);
    });
    When('발급 서버가 받으면', async () => {
      status = (await handlerOf()(req)).status;
    });
    Then('401로 거부한다', () => expect(status).toBe(401));
  });

  Scenario('Discord 연결 확인(PING)에 응답한다', ({ Given, When, Then }) => {
    let req: ReturnType<typeof signed>;
    let res: { status: number; body: unknown };
    Given('Discord 키로 서명한 PING 요청', () => {
      req = signed({ type: 1 });
    });
    When('발급 서버가 받으면', async () => {
      res = await handlerOf()(req);
    });
    Then('PONG으로 답한다', () => expect(res).toEqual({ status: 200, body: { type: 1 } }));
  });

  Scenario('/license 답은 본인만 보이고 토큰을 담는다', ({ Given, When, Then }) => {
    let req: ReturnType<typeof signed>;
    let res: { status: number; body: unknown };
    Given('후원 역할이 있는 사용자의 서명된 /license 요청', () => {
      req = signed({
        type: 2,
        guild_id: GUILD,
        data: { name: 'license' },
        member: { user: { id: '42' }, roles: [ROLE] },
      });
    });
    When('발급 서버가 받으면', async () => {
      res = await handlerOf()(req);
    });
    Then('본인만 보이는 답에 앱이 받아 주는 토큰이 들어 있다', () => {
      const data = (res.body as { type: number; data: { content: string; flags: number } }).data;
      expect(res.status).toBe(200);
      expect(data.flags).toBe(64); // EPHEMERAL
      const token = /```\n(.+)\n```/.exec(data.content)?.[1] ?? '';
      expect(verify(token)).toMatchObject({ ok: { holder: 'discord:42' } });
    });
  });
});
