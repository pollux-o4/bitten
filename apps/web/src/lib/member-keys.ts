// SHARE-008 5·6 · SHARE-005 9: 내보낼 수 없는 CryptoKey로 IndexedDB에 보관한다(평문 저장 금지).
import { accountKeys } from '@bitten/contracts';
import { fromB64url } from './bytes';
import { unwrapPrivate } from './member-seal';

const DB = 'bitten-member';
const STORE = 'keys';
export interface KeyShelf<T> {
  get(): Promise<T | undefined>;
  put(value: T | undefined): Promise<void>;
}
function idbShelf<T>(ID: string): KeyShelf<T> {
  const db = new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const tx = async (mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest) => {
    const req = go((await db).transaction(STORE, mode).objectStore(STORE));
    return new Promise<unknown>((ok, no) => {
      req.onsuccess = () => ok(req.result);
      req.onerror = () => no(req.error);
    });
  };
  return {
    get: async () => (await tx('readonly', (s) => s.get(ID))) as T | undefined,
    put: async (v) => void (await tx('readwrite', (s) => (v ? s.put(v, ID) : s.delete(ID)))),
  };
}
function memoryShelf<T>(): KeyShelf<T> {
  let kept: T | undefined;
  return {
    get: async () => kept,
    put: async (k) => {
      kept = k;
    },
  };
}
export const keyShelf = <T>(id: string): KeyShelf<T> =>
  typeof indexedDB === 'undefined' ? memoryShelf<T>() : idbShelf<T>(id);

interface Wrapped {
  wrapSalt: string;
  wrappedKey: string;
}
interface DeviceKeyRecord extends Wrapped {
  key?: CryptoKey;
}
const shelf = keyShelf<DeviceKeyRecord | CryptoKey>('seal');
// 예전 기록(주인 없는 CryptoKey 하나)은 주인 모름으로 읽는다: 다음 로그인 때 다시 확인된다.
const read = async (): Promise<DeviceKeyRecord | undefined> => {
  const v = await shelf.get();
  return v && !('wrappedKey' in v) ? { wrapSalt: '', wrappedKey: '', key: v } : v;
};
const sameOwner = (a: Wrapped, b: Wrapped) => a.wrappedKey === b.wrappedKey;

export const deviceKey = {
  get: async () => (await read())?.key,
  keep: (key: CryptoKey, w: Wrapped) => shelf.put({ ...w, key }),
  async signedIn(w: Wrapped): Promise<void> {
    const r = await read();
    if (r?.key && sameOwner(r, w)) return;
    await shelf.put({ wrapSalt: w.wrapSalt, wrappedKey: w.wrappedKey });
  },
  // SHARE-005 9
  async unlock(recovery: string): Promise<CryptoKey> {
    const r = await read();
    if (!r?.wrappedKey) throw new Error('no wrapped key on this device');
    const { wrap } = await accountKeys(recovery.trim(), fromB64url(r.wrapSalt));
    const key = await unwrapPrivate(fromB64url(r.wrappedKey), wrap);
    await shelf.put({ wrapSalt: r.wrapSalt, wrappedKey: r.wrappedKey, key });
    return key;
  },
  forget: () => shelf.put(undefined),
};
