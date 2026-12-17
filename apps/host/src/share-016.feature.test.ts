import type { AddressInfo } from 'node:net';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API } from '@bitten/contracts';
import { afterAll, expect } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { trustRelayOrigin } from './http/guard.ts';
import {
  createOwnerPairing,
  OWNER_PAIR_TTL_MS,
  type OwnerPairClaimResult,
  type OwnerPairIssueResult,
  type OwnerPairing,
} from './owner-pairing.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-016.feature');

function makePairing() {
  let time = 1_700_000_000_000;
  let seq = 1;
  const random = (n: number) => {
    const out = new Uint8Array(n);
    out.fill(seq++);
    return out;
  };
  const pairing = createOwnerPairing({ now: () => time, random });
  return {
    pairing,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

const app = createApp({
  engines: createEngineRegistry([createFakeComfy('local')]),
  store: createMemoryStore(),
  memory: () => ({ total: 32 * 2 ** 30, free: 8 * 2 ** 30 }),
}).listen(0, '127.0.0.1');
afterAll(() => app.close());
const at = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;
/** 밖의 폰: 중계(serve·relay)를 거쳐 온 요청. */
const PHONE = { 'x-forwarded-for': '100.64.0.9' };
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(at(path), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'share_016_owner_pairing_wired 이 PC에서 만든 코드로 밖의 폰이 방장으로 들어온다',
    ({ Given, When, Then, And }) => {
      let status = 0;
      let code = '';
      let cookie = '';
      Given('host가 떠 있다', () => {});
      When('밖의 폰이 코드 없이 방장 화면을 열면', async () => {
        status = (await fetch(at(API.storage), { headers: PHONE })).status;
      });
      Then('401로 막힌다', () => expect(status).toBe(401));
      When('밖의 폰이 짝 코드를 만들려 하면', async () => {
        status = (await post(API.ownerPairings, {}, PHONE)).status;
      });
      Then('막힌다', () => expect(status).toBeGreaterThanOrEqual(401));
      When('이 PC가 짝 코드를 만들고 밖의 폰이 그 코드로 기기를 등록하면', async () => {
        code = ((await (await post(API.ownerPairings, {})).json()) as { code: string }).code;
        const res = await post(API.ownerDevices, { code }, PHONE);
        status = res.status;
        cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      });
      Then('폰은 방장 쿠키를 받고 방장 화면을 연다', async () => {
        expect(status).toBe(201);
        expect(cookie).toMatch(/^bitten_owner=/);
        expect((await fetch(at(API.storage), { headers: { ...PHONE, cookie } })).status).toBe(200);
      });
      And('같은 코드는 다시 쓸 수 없다', async () => {
        expect((await post(API.ownerDevices, { code }, PHONE)).status).toBe(401);
      });
    },
  );

  Scenario(
    'share_016_owner_pairing_normal 루프백에서 발급한 코드로 교환한 토큰이 검증된다',
    ({ Given, When, Then }) => {
      let pairing: OwnerPairing;
      let issued: OwnerPairIssueResult;
      let claimed: OwnerPairClaimResult;

      Given('고정 시계와 난수 생성기를 주입한 방장 페어링 저장소', () => {
        ({ pairing } = makePairing());
      });

      When('루프백에서 페어링 코드를 발급하고 그 코드로 토큰을 교환하면', () => {
        issued = pairing.issue(true);
        expect('code' in issued).toBe(true);
        if ('code' in issued) {
          claimed = pairing.claim(issued.code);
        }
      });

      Then('코드와 토큰은 32바이트 base64url이고 발급된 토큰은 검증을 통과한다', () => {
        expect('code' in issued).toBe(true);
        expect('token' in claimed).toBe(true);
        if ('code' in issued && 'token' in claimed) {
          expect(Buffer.from(issued.code, 'base64url').length).toBe(32);
          expect(Buffer.from(claimed.token, 'base64url').length).toBe(32);
          expect(pairing.verify(claimed.token)).toBe(true);
          expect(pairing.verify('not-a-valid-token')).toBe(false);
        }
      });
    },
  );

  Scenario('share_016_owner_pairing_remote_forbidden 원격에서 발급을 요청하면 거절된다', ({ Given, When, Then }) => {
    let pairing: OwnerPairing;
    let issued: OwnerPairIssueResult;

    Given('고정 시계와 난수 생성기를 주입한 방장 페어링 저장소', () => {
      ({ pairing } = makePairing());
    });

    When('원격에서 페어링 코드 발급을 요청하면', () => {
      issued = pairing.issue(false);
    });

    Then('forbidden 오류를 돌려준다', () => {
      expect(issued).toEqual({ error: 'forbidden' });
    });
  });

  Scenario('share_016_owner_pairing_expired 2분이 지난 코드는 만료로 거절된다', ({ Given, When, Then }) => {
    let pairing: OwnerPairing;
    let advance: (ms: number) => void;
    let claimed: OwnerPairClaimResult;

    Given('고정 시계와 난수 생성기를 주입한 방장 페어링 저장소', () => {
      ({ pairing, advance } = makePairing());
    });

    When('루프백에서 코드를 발급하고 2분이 지난 뒤 교환을 시도하면', () => {
      const issued = pairing.issue(true);
      expect('code' in issued).toBe(true);
      advance(OWNER_PAIR_TTL_MS);
      if ('code' in issued) {
        claimed = pairing.claim(issued.code);
      }
    });

    Then('expired 오류를 돌려준다', () => {
      expect(claimed).toEqual({ error: 'expired' });
    });
  });

  Scenario(
    'share_016_owner_pairing_reuse 이미 쓴 코드는 used, 없는 코드는 invalid로 거절된다',
    ({ Given, When, Then }) => {
      let pairing: OwnerPairing;
      let reused: OwnerPairClaimResult;
      let unknown: OwnerPairClaimResult;

      Given('고정 시계와 난수 생성기를 주입한 방장 페어링 저장소', () => {
        ({ pairing } = makePairing());
      });

      When('루프백에서 발급한 코드를 한 번 교환한 뒤 같은 코드와 없는 코드로 다시 시도하면', () => {
        const issued = pairing.issue(true);
        expect('code' in issued).toBe(true);
        if ('code' in issued) {
          const first = pairing.claim(issued.code);
          expect('token' in first).toBe(true);
          reused = pairing.claim(issued.code);
          unknown = pairing.claim('unknown-code');
        }
      });

      Then('같은 코드는 used, 없는 코드는 invalid 오류를 돌려준다', () => {
        expect(reused).toEqual({ error: 'used' });
        expect(unknown).toEqual({ error: 'invalid' });
      });
    },
  );

  Scenario('share_016_owner_pairing_revoke_all revokeAll 호출 후 기존 토큰은 무효가 된다', ({ Given, When, Then }) => {
    let pairing: OwnerPairing;
    let token = '';

    Given('고정 시계와 난수 생성기를 주입한 방장 페어링 저장소', () => {
      ({ pairing } = makePairing());
    });

    When('루프백에서 코드를 발급해 토큰을 받은 뒤 revokeAll을 호출하면', () => {
      const issued = pairing.issue(true);
      expect('code' in issued).toBe(true);
      if ('code' in issued) {
        const claimed = pairing.claim(issued.code);
        expect('token' in claimed).toBe(true);
        if ('token' in claimed) {
          token = claimed.token;
        }
      }
      expect(pairing.verify(token)).toBe(true);
      pairing.revokeAll();
    });

    Then('기존 토큰의 검증 결과는 거짓이다', () => {
      expect(pairing.verify(token)).toBe(false);
    });
  });

  Scenario('share_016_relay_origin_qr_pairing Relay 출처에서 QR 연결', ({ Given, When, Then }) => {
    let status = 0;
    let cookie = '';

    Given('host가 떠 있고 중계 출처가 등록되어 있다', () => {
      trustRelayOrigin('wss://relay.example.app');
    });

    When('등록되지 않은 출처에서 POST 요청을 보내면', async () => {
      status = (await post(API.ownerDevices, { code: 'x' }, { ...PHONE, origin: 'https://other.example.app' })).status;
    });

    Then('403으로 막힌다', () => {
      expect(status).toBe(403);
    });

    When('등록된 중계 출처에서 방장 짝 코드로 기기를 등록하면', async () => {
      const issued = (await (await post(API.ownerPairings, {})).json()) as { code: string };
      const res = await post(
        API.ownerDevices,
        { code: issued.code },
        { ...PHONE, origin: 'https://relay.example.app' },
      );
      status = res.status;
      cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    });

    Then('201로 방장 쿠키를 받는다', () => {
      expect(status).toBe(201);
      expect(cookie).toMatch(/^bitten_owner=/);
    });
  });
});
