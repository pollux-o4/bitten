import { afterEach, expect, test, vi } from 'vitest';
import { deviceKey } from './member-keys';

const fakeKey = {} as CryptoKey;
const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
afterEach(() => vi.unstubAllGlobals());

test('share_008_device_key 한 기기에서 다른 계정으로 로그인하면 앞 계정 열쇠를 버리고 복구 비밀번호를 기다린다', async () => {
  vi.stubGlobal('localStorage', memory());
  await deviceKey.keep(fakeKey, 'A');
  await deviceKey.signedIn({ wrapSalt: 's', wrappedKey: 'A' });
  expect(await deviceKey.get()).toBe(fakeKey); // 같은 계정은 그대로
  await deviceKey.signedIn({ wrapSalt: 's', wrappedKey: 'B' });
  expect(await deviceKey.get()).toBeUndefined(); // 남의 열쇠로 열지 않는다 → 잠김 화면
  expect(localStorage.getItem('bitten-member-wrapped')).toContain('"B"');
});
