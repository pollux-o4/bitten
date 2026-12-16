// SHARE-011, ADR-0029
import type { DmKeysDto, SealKeyDto } from '@bitten/contracts';
import { deviceKey, keyShelf } from './member-keys';
import { type SharedGalleryApi, sharedGalleryApi } from './share-api';

type DmDevice = { priv: CryptoKey; key: SealKeyDto } | 'locked';
export interface DmDeviceSource {
  pick(keys: DmKeysDto): Promise<DmDevice>;
  /** 방장이 메시지를 열기 전에도 참여자가 보낼 수 있게 공개키를 미리 등록. */
  warm(): Promise<void>;
}

const memberDevice = (): DmDeviceSource => ({
  async pick(keys) {
    const priv = await deviceKey.get();
    const key = keys.mine[0];
    return priv && key ? { priv, key } : 'locked';
  },
  warm: async () => {},
});

/** 경합 시 두 키가 생성되는 것을 막기 위해 싱글턴 Promise로 한 번만 생성. */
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

const ownerDm = ownerDevice(() => sharedGalleryApi.owner);
export const warmOwnerDm = (): Promise<void> => ownerDm.warm().catch(() => {});
