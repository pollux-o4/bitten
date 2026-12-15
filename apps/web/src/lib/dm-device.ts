// SHARE-011 6 · ADR-0029: 이 기기의 메시지 열쇠(Strategy). 참여자는 계정 봉인 열쇠, 방장은 기기마다 만든 열쇠.
import type { DmKeysDto, SealKeyDto } from '@bitten/contracts';
import { deviceKey, keyShelf } from './member-keys';
import { type SharedGalleryApi, sharedGalleryApi } from './share-api';

/** 이 기기가 쓰는 열쇠. 없으면 'locked'(참여자가 복구 비밀번호를 아직 안 넣음). */
type DmDevice = { priv: CryptoKey; key: SealKeyDto } | 'locked';
export interface DmDeviceSource {
  /** 대화 열쇠 목록(mine)을 보고 이 기기 열쇠를 고른다. */
  pick(keys: DmKeysDto): Promise<DmDevice>;
  /** 받을 준비: 방장 기기 열쇠를 미리 등록해, 방장이 메시지를 열기 전에도 참여자가 보낼 수 있게 한다. */
  warm(): Promise<void>;
}

/** 참여자: 개인키는 계정 봉인 열쇠(SHARE-005 9로 이 기기에 들인 것), 공개키는 host가 아는 계정 열쇠(mine 첫째). */
const memberDevice = (): DmDeviceSource => ({
  async pick(keys) {
    const priv = await deviceKey.get();
    const key = keys.mine[0];
    return priv && key ? { priv, key } : 'locked';
  },
  // 참여자 공개키는 참여할 때 host가 이미 안다(계정 봉인 열쇠).
  warm: async () => {},
});

/**
 * 방장 기기 열쇠: 처음 쓸 때 내보낼 수 없는 열쇠를 만들어 IndexedDB에 둔다.
 * 이 기기에 하나뿐이어야 한다: 앱 시작(warm)과 대화 화면이 동시에 찾아도 한 번만 만든다(경합 시 둘이 생기면
 * 먼저 등록된 열쇠로 온 글을 못 연다).
 */
let ownerKey: Promise<{ priv: CryptoKey; key: SealKeyDto }> | undefined;
const ownerKeyOnce = () =>
  (ownerKey ??= (async () => {
    const shelf = keyShelf<{ priv: CryptoKey; key: SealKeyDto }>('dm');
    const kept = await shelf.get();
    if (kept) return kept;
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const { x = '', y = '' } = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const made = { priv: pair.privateKey, key: { kty: 'EC', crv: 'P-256', x, y } as const };
    await shelf.put(made);
    return made;
  })().catch((e) => {
    ownerKey = undefined;
    throw e;
  }));

/** 방장: 기기 열쇠의 공개키를 host에 한 번 등록한다. */
function ownerDevice(api: () => SharedGalleryApi): DmDeviceSource {
  let registered: Promise<void> | undefined;
  const mine = ownerKeyOnce;
  const ready = async () => {
    const d = await mine();
    registered ??= api()
      .registerDmKey(d.key)
      .catch((e) => {
        registered = undefined;
        throw e;
      });
    await registered;
    return d;
  };
  return {
    pick: ready,
    warm: async () => {
      await ready();
    },
  };
}

export const dmDevice = (side: 'owner' | 'member', api: () => SharedGalleryApi): DmDeviceSource =>
  side === 'owner' ? ownerDevice(api) : memberDevice();

/** 방장 앱 시작·함께 쓰기 켜기 때 부른다. 꺼져 있으면 host가 거절하고, 그때는 다음 기회에 다시. */
const ownerDm = ownerDevice(() => sharedGalleryApi.owner);
export const warmOwnerDm = (): Promise<void> => ownerDm.warm().catch(() => {});
