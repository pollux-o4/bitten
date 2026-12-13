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
import { mineSource, openMine, type PhotoSource, sharedSource, usePhotoList } from './lib/photo-source';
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
  Scenario(
    'share_006_gallery_screen 봉인본을 이 기기에서 풀어 보고, 동의해 방에 올리고, 방이 닫히면 알린다',
    ({ Given, When, Then }) => {
      const sent: string[] = [];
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
          [API.memberGallery]: () =>
            Response.json({ id: 's1', createdAt: 2, host: false, mine: true, removable: true }),
          [`${API.memberGallery}?order=new`]: () =>
            Response.json({ code: 'plan.proRequired', message: 'pro' }, { status: 402 }),
        };
        vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
          sent.push(String(init?.body ?? ''));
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
      When('설정값 없이 동의해 방에 올리면', async () => {
        const { b64url } = await import('./lib/bytes');
        await sharedGalleryApi.member.publish({ image: b64url(await openMine('a1')), agreed: true });
      });
      Then('host에 간 본문은 풀린 그림이고 설정값이 없다', () => {
        const body = JSON.parse(sent.at(-1) ?? '{}');
        expect(Buffer.from(body.image, 'base64url')).toEqual(Buffer.from(PNG));
        expect(body).toMatchObject({ agreed: true });
        expect(body.settings).toBeUndefined();
      });
      When('방장의 Pro가 끝난 뒤 공용 갤러리를 열면', () => show(sharedSource(sharedGalleryApi.member)));
      Then('공용 목록은 {string}이다', (_, phase: string) => {
        expect(list.phase.value).toBe(phase);
        vi.unstubAllGlobals();
      });
    },
  );
});
