import {
  createCipheriv,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, apiPath, type JobDto, type SealKeyDto } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { ref } from 'vue';
import { circlePeople, memoryReactions } from './lib/feed';
import { accountBody, signInWithPassword } from './lib/member-account';
import { deviceKey } from './lib/member-keys';
import {
  author,
  mineSource,
  openMine,
  type Photo,
  type PhotoSource,
  publishBody,
  sharedSource,
  shelfSummary,
  usePhotoList,
} from './lib/photo-source';
import { sharedGalleryApi } from './lib/share-api';

// SHARE-006·008 화면 연결의 정본은 features/SHARE-006.feature. host는 가짜 fetch, 봉인은 host seal.ts 형식을 그대로 따른다.
const feature = await loadFeature('apps/web/features/SHARE-006.feature');

/** host seal.ts와 같은 형식(임시 공개키 65B ‖ IV ‖ 암호문 ‖ 태그). web은 host를 import하지 않으므로 형식 고정용 사본. */
function seal(to: SealKeyDto, plain: Uint8Array): Uint8Array {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const eph = publicKey.export({ format: 'der', type: 'spki' }).subarray(-65);
  const secret = diffieHellman({ privateKey, publicKey: createPublicKey({ key: to, format: 'jwk' }) });
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', Buffer.from(hkdfSync('sha256', secret, eph, 'bitten-seal-v1', 32)), iv);
  return Buffer.concat([eph, iv, c.update(plain), c.final(), c.getAuthTag()]);
}
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA';
const job = { id: 'j1', createdAt: 1, prompt: '노을', assetIds: ['a1'] } as JobDto;

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_006_gallery_screen 봉인본을 이 기기에서 풀어 보고, 방이 닫히면 알린다', ({ Given, When, Then }) => {
    let sealed: Uint8Array = new Uint8Array();
    let list: ReturnType<typeof usePhotoList>;
    const show = async (s: PhotoSource) => {
      list = usePhotoList(ref(s));
      await vi.waitFor(() => expect(list.phase.value).not.toBe('loading'));
    };
    Given('이 기기 키로 봉인한 그림 하나를 주는 가짜 host', async () => {
      const store = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      });
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
      const { account, sealKey } = await accountBody('secret1', 'RECOVERY0123456789ab');
      sealed = seal(sealKey, PNG);
      const routes: Record<string, () => Response> = {
        [API.memberSalts]: () => Response.json({ authSalt: SALT, wrapSalt: account.wrapSalt }),
        [API.memberPasswordSessions]: () => Response.json({ name: '민지', ...account }),
        [apiPath(API.memberAssetFile, { id: 'a1' })]: () => new Response(new Uint8Array(sealed)),
        [API.memberGallery]: () => Response.json({ id: 's1', createdAt: 2, host: false, mine: true, removable: true }),
        [`${API.memberGallery}?order=new`]: () =>
          Response.json({ code: 'plan.proRequired', message: 'pro' }, { status: 402 }),
      };
      vi.stubGlobal('fetch', async (path: string) => {
        return (routes[path] ?? (() => new Response(null, { status: 404 })))();
      });
    });
    When('열쇠가 없는 새 기기에서 내 그림을 열면', async () => {
      await deviceKey.forget();
      await signInWithPassword('민지', 'secret1');
      await show(mineSource([job]));
    });
    Then('목록은 {string}이다', (_, phase: string) => {
      expect(list.phase.value).toBe(phase);
    });
    When('복구 비밀번호로 열쇠를 풀면', async () => {
      await deviceKey.unlock('RECOVERY0123456789ab');
      await list.reload();
    });
    Then('목록은 {string}이고 그림이 풀린 주소로 보인다', async (_, phase: string) => {
      expect(list.phase.value).toBe(phase);
      expect(list.srcs.value.a1).toBe('blob:x');
      expect(await openMine('a1')).toEqual(PNG);
    });
    When('방장의 Pro가 끝난 뒤 공용 갤러리를 열면', () => show(sharedSource(sharedGalleryApi.member)));
    Then('공용 목록은 {string}이다', (_, phase: string) => {
      expect(list.phase.value).toBe(phase);
      vi.unstubAllGlobals();
    });
  });

  Scenario(
    'share_006_shared_feed 공용 피드는 올린 사람을 한 규칙으로 부르고, 고른 때만 프롬프트를 보낸다',
    ({ Given, When, Then }) => {
      let photos: Photo[] = [];
      const asked: string[] = [];
      let body: ReturnType<typeof publishBody>;
      const IMG = Uint8Array.from([1, 2, 3]);
      Given('내 것 하나, 방장 것 하나, 민지 것 하나가 올라온 공용 목록', async () => {
        vi.stubGlobal('fetch', async (path: string) => {
          asked.push(path);
          return Response.json([
            { id: 's1', createdAt: 3, name: '민', host: false, mine: true, removable: true },
            { id: 's2', createdAt: 2, host: true, mine: false, removable: false },
            { id: 's3', createdAt: 1, name: '민지', host: false, mine: false, removable: false },
          ]);
        });
        photos = await sharedSource(sharedGalleryApi.owner).list();
      });
      Then('올린 사람은 차례로 {string}이고 요약은 3장 3명이다', (_, names: string) => {
        expect(photos.map((p) => author(p).label).join()).toBe(names);
        expect(shelfSummary(photos)).toEqual({ count: 3, people: 3 });
      });
      When('「내가 올린」으로 거르면', async () => {
        await sharedSource(sharedGalleryApi.owner, 'mine').list();
      });
      Then('host에 {string}으로 묻는다', (_, q: string) => {
        expect(asked.at(-1)).toContain(q);
        vi.unstubAllGlobals();
      });
      When('프롬프트 {string}인 그림을 설정값 없이 올리면', (_, prompt: string) => {
        body = publishBody(IMG, { prompt }, false);
      });
      Then('본문에 설정값이 없다', () => {
        expect(body).toEqual({ image: IMG, agreed: true });
      });
      When('같은 그림을 설정값과 함께 올리면', () => {
        body = publishBody(IMG, { prompt: '노을' }, true);
      });
      Then('본문의 설정값은 프롬프트 {string}뿐이다', (_, prompt: string) => {
        expect(body.settings).toEqual({ prompt });
      });
    },
  );

  Scenario(
    'share_006_feed_reactions 피드는 사람마다 서클 한 칸을 두고, 반응은 그림마다 따로며 빈 댓글은 막는다',
    ({ Given, When, Then }) => {
      let photos: Photo[] = [];
      const store = memoryReactions();
      Given('{string} 순으로 올라온 피드', (_, names: string) => {
        photos = names.split(',').map((n, i) => {
          const base = { id: `f${i}`, createdAt: -i, alt: '' };
          if (n === '나') return { ...base, mine: true };
          return n === '방장' ? base : { ...base, by: n };
        });
      });
      Then('서클 줄은 {string}이다', (_, names: string) => {
        expect(
          circlePeople(photos)
            .map((p) => p.name)
            .join(),
        ).toBe(names);
      });
      When('첫 그림에 하트를 켜면', () => {
        store.of('f0').liked = true;
      });
      Then('둘째 그림 하트는 꺼져 있다', () => expect(store.of('f1').liked).toBe(false));
      When('빈 댓글과 {string}를 달면', (_, text: string) => {
        store.comment('f0', '나', '   ');
        store.comment('f0', '나', text);
      });
      Then('댓글은 {string} 하나다', (_, text: string) => {
        expect(store.of('f0').comments.map((c) => c.text)).toEqual([text]);
      });
    },
  );
});
