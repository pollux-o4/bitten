// SHARE-008 5·6 · SHARE-005 9: 이 기기의 봉인 개인키. 내보낼 수 없는 CryptoKey로 IndexedDB에 둔다(평문 바이트로 저장하지 않음).
// 새 기기는 host가 준 감싼 사본(복구 비밀번호로만 풀림)을 들고 있다가, 처음 그림을 열 때 한 번 묻는다.
import { accountKeys } from '@bitten/contracts';
import { fromB64url } from './bytes';
import { unwrapPrivate } from './member-seal';

const DB = 'bitten-member';
const STORE = 'keys';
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

/** 계정의 감싼 사본(host는 풀 수 없다). wrappedKey는 계정마다 달라 이 기기 열쇠의 주인 표시로도 쓴다. */
interface Wrapped {
  wrapSalt: string;
  wrappedKey: string;
}
/**
 * 이 기기의 봉인 열쇠 기록 하나(SSoT): 주인 계정의 감싼 사본 + 풀린 열쇠(있으면).
 * 상태: 없음 → 들고 있음(key 없음, 복구 비밀번호 대기) → 열림(key 있음).
 */
interface DeviceKeyRecord extends Wrapped {
  key?: CryptoKey;
}
const shelf = keyShelf<DeviceKeyRecord | CryptoKey>('seal');
/** 예전 기록(주인 없는 CryptoKey 하나)은 주인 모름으로 읽는다: 다음 로그인 때 다시 확인된다. */
const read = async (): Promise<DeviceKeyRecord | undefined> => {
  const v = await shelf.get();
  return v && !('wrappedKey' in v) ? { wrapSalt: '', wrappedKey: '', key: v } : v;
};
const sameOwner = (a: Wrapped, b: Wrapped) => a.wrappedKey === b.wrappedKey;

export const deviceKey = {
  get: async () => (await read())?.key,
  /** 참여할 때 만든 열쇠: 바로 열림. */
  keep: (key: CryptoKey, w: Wrapped) => shelf.put({ ...w, key }),
  /** 로그인: 같은 계정의 열린 열쇠면 그대로, 아니면 그 계정 사본만 들고 복구 비밀번호를 기다린다. */
  async signedIn(w: Wrapped): Promise<void> {
    const r = await read();
    if (r?.key && sameOwner(r, w)) return;
    await shelf.put({ wrapSalt: w.wrapSalt, wrappedKey: w.wrappedKey });
  },
  /** SHARE-005 9: 복구 비밀번호로 풀어 이 기기에 둔다. 틀리면 예외. */
  async unlock(recovery: string): Promise<CryptoKey> {
    const r = await read();
    if (!r?.wrappedKey) throw new Error('no wrapped key on this device');
    const { wrap } = await accountKeys(recovery.trim(), fromB64url(r.wrapSalt));
    const key = await unwrapPrivate(fromB64url(r.wrappedKey), wrap);
    await shelf.put({ wrapSalt: r.wrapSalt, wrappedKey: r.wrappedKey, key });
    return key;
  },
  /** 로그아웃·나가기: 이 기기에서 열쇠를 지운다(감싼 사본은 host에 남아 다시 로그인하면 복구 비밀번호로 연다). */
  forget: () => shelf.put(undefined),
};
