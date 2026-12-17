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
import { accountBody, signInWithPassword } from './lib/member-account';
import { deviceKey } from './lib/member-keys';
import { usePhotoList } from './lib/photo-list';
import {
  author,
  mineSource,
  openMine,
  type Photo,
  type PhotoSource,
  publishBody,
  sharedSource,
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
        [`${API.memberGallery}?order=new&limit=12`]: () =>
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
    'share_006_shared_feed 공용 피드는 올린 사람을 한 규칙으로 부르고, 고른 것만 보낸다',
    ({ Given, When, Then, And }) => {
      let photos: Photo[] = [];
      let body: ReturnType<typeof publishBody>;
      const IMG = Uint8Array.from([1, 2, 3]);
      Given('내 것 하나, 방장 것 하나, 민지 것 하나가 올라온 공용 목록', async () => {
        vi.stubGlobal('fetch', async () =>
          Response.json([
            { id: 's1', createdAt: 3, name: '민', host: false, mine: true, removable: true },
            { id: 's2', createdAt: 2, host: true, mine: false, removable: false, sensitive: true },
            { id: 's3', createdAt: 1, name: '민지', host: false, mine: false, removable: false },
          ]),
        );
        photos = await sharedSource(sharedGalleryApi.owner).list();
        vi.unstubAllGlobals();
      });
      Then('올린 사람은 차례로 {string}이다', (_, names: string) => {
        expect(photos.map((p) => author(p).label).join()).toBe(names);
      });
      And('민감 표시는 차례로 {string}이다', (_, marks: string) => {
        expect(photos.map((p) => (p.sensitive ? '예' : '아니오')).join()).toBe(marks);
      });
      When('프롬프트 {string}인 그림을 설정값 없이 올리면', (_, prompt: string) => {
        body = publishBody(IMG, { prompt }, { withSettings: false, sensitive: false });
      });
      Then('본문에 설정값이 없다', () => {
        expect(body).toEqual({ image: IMG, agreed: true });
      });
      When('같은 그림을 설정값과 함께 올리면', () => {
        body = publishBody(IMG, { prompt: '노을' }, { withSettings: true, sensitive: false });
      });
      Then('본문의 설정값은 프롬프트 {string}뿐이다', (_, prompt: string) => {
        expect(body.settings).toEqual({ prompt });
      });
      When('같은 그림을 민감한 콘텐츠로 올리면', () => {
        body = publishBody(IMG, { prompt: '노을' }, { withSettings: false, sensitive: true });
      });
      Then('본문에 민감 표시가 있다', () => {
        expect(body.sensitive).toBe(true);
      });
    },
  );

  Scenario(
    'share_006_feed_pages 피드는 한 쪽씩 부르고, 그새 올라온 새 글이 있어도 이어 받은 쪽에 겹침이 없다',
    ({ Given, When, Then, And }) => {
      // host pageOf와 같은 규칙의 가짜: 최신 순, after 다음부터 limit장.
      const room = Array.from({ length: 13 }, (_, i) => ({ id: `s${13 - i}`, createdAt: 13 - i, author: 'a' }));
      const asked: Record<string, unknown>[] = [];
      const api = {
        list: async (q: { limit?: number; after?: string } = {}) => {
          asked.push(q);
          const from = q.after ? room.findIndex((r) => r.id === q.after) + 1 : 0;
          return room.slice(from, from + (q.limit ?? room.length));
        },
        fileUrl: (id: string) => `/f/${id}`,
      };
      let list!: ReturnType<typeof usePhotoList>;
      Given('공용 그림 13장이 올라온 방에서 피드를 연다', async () => {
        list = usePhotoList(ref(sharedSource(api as never)));
        await vi.waitFor(() => expect(list.phase.value).toBe('ready'));
      });
      Then('첫 쪽은 12장이고 더 받을 것이 있다', () => {
        expect(list.items.value).toHaveLength(12);
        expect(list.more.value).toBe('idle');
      });
      When('새 그림 하나가 맨 앞에 올라온 뒤 끝까지 내려 다음 쪽을 두 번 부른다', async () => {
        room.unshift({ id: 's14', createdAt: 14, author: 'a' });
        await Promise.all([list.loadMore(), list.loadMore()]);
      });
      Then('다음 쪽은 마지막으로 받은 그림 다음부터라 13장 모두 한 번씩만 있고 끝이다', () => {
        const ids = list.items.value.map((p) => p.id);
        expect(new Set(ids).size).toBe(13);
        expect(ids.at(-1)).toBe('s1');
        expect(list.more.value).toBe('done');
      });
      And('요청은 모두 쪽 크기와 커서를 달고 나갔다', () => {
        expect(asked).toEqual([
          { order: 'new', limit: 12 },
          { order: 'new', limit: 12, after: 's2', offset: 12 },
        ]);
      });
    },
  );
});
