// SHARE-008 5·6 · SHARE-005 9: 이 기기의 봉인 개인키. 내보낼 수 없는 CryptoKey로 IndexedDB에 둔다(평문 바이트로 저장하지 않음).
// 새 기기는 host가 준 감싼 사본(복구 비밀번호로만 풀림)을 들고 있다가, 처음 그림을 열 때 한 번 묻는다.
import { accountKeys } from '@bitten/contracts';
import { fromB64url } from './bytes';
import { unwrapPrivate } from './member-seal';

const DB = 'bitten-member';
const STORE = 'keys';
const WRAPPED = 'bitten-member-wrapped';
/** 이 기기 열쇠가 어느 계정 것인지(그 계정의 감싼 사본). 한 기기에서 계정을 바꿔도 남의 열쇠로 열지 않게 한다. */
const OWNER = 'bitten-member-owner';

/** 열쇠 보관소(Strategy): 브라우저는 IndexedDB, IndexedDB가 없는 곳(테스트)은 메모리. 값은 구조화 복제(CryptoKey 그대로). */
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
const shelf = keyShelf<CryptoKey>('seal');

/** 로그인 응답의 감싼 사본(host는 풀 수 없다). 풀기 전까지만 둔다. */
interface Wrapped {
  wrapSalt: string;
  wrappedKey: string;
}

export const deviceKey = {
  get: () => shelf.get(),
  keep: (key: CryptoKey, wrappedKey: string) => {
    localStorage.setItem(OWNER, wrappedKey);
    return shelf.put(key);
  },
  /** 로그인: 이 계정의 열쇠가 이미 있으면 그대로, 없거나 다른 계정 것이면 지우고 감싼 사본을 들고 기다린다. */
  async signedIn(w: Wrapped): Promise<void> {
    if (localStorage.getItem(OWNER) === w.wrappedKey && (await shelf.get())) return;
    await shelf.put(undefined);
    localStorage.setItem(OWNER, w.wrappedKey);
    localStorage.setItem(WRAPPED, JSON.stringify({ wrapSalt: w.wrapSalt, wrappedKey: w.wrappedKey }));
  },
  /** SHARE-005 9: 복구 비밀번호로 풀어 이 기기에 둔다. 틀리면 예외. */
  async unlock(recovery: string): Promise<CryptoKey> {
    const w = JSON.parse(localStorage.getItem(WRAPPED) ?? 'null') as Wrapped | null;
    if (!w) throw new Error('no wrapped key on this device');
    const { wrap } = await accountKeys(recovery.trim(), fromB64url(w.wrapSalt));
    const key = await unwrapPrivate(fromB64url(w.wrappedKey), wrap);
    await shelf.put(key);
    localStorage.removeItem(WRAPPED);
    return key;
  },
  /** 로그아웃: 이 기기에서 열쇠를 지운다(감싼 사본은 host에 남아 다시 로그인하면 복구 비밀번호로 연다). */
  forget: () => {
    localStorage.removeItem(WRAPPED);
    localStorage.removeItem(OWNER);
    return shelf.put(undefined);
  },
};
