import { keyId, type MessageDto, type SendSealedDto } from '@bitten/contracts';
import type { Ref } from 'vue';
import type { DmDeviceSource } from './dm-device';
import { type DmKey, newNonce, openFrom, sealFor, withIds } from './dm-seal';
import type { SharedGalleryApi } from './share-api';

export interface OpenedMessage {
  id: string;
  at: number;
  mine: boolean;
  text?: string;
  state?: 'sending' | 'failed';
}
type ThreadKeys = { partner: string; mine: DmKey[]; theirs: DmKey[] };

// SHARE-011 · ADR-0029: 상대 열쇠가 비어 있으면 캐시하지 않고, 푼 글만 id로 캐시
export function createDmCipher(api: Ref<SharedGalleryApi>, device: DmDeviceSource) {
  const keyCache = new Map<string, Promise<ThreadKeys>>();
  const keysOf = (partner: string) => {
    let k = keyCache.get(partner);
    if (!k) {
      k = api.value
        .dmKeys(partner)
        .then(async (d) => ({ partner, mine: await withIds(d.mine), theirs: await withIds(d.theirs) }));
      k.then((x) => x.theirs.length || keyCache.delete(partner)).catch(() => keyCache.delete(partner));
      keyCache.set(partner, k);
    }
    return k;
  };
  const me = async (keys: ThreadKeys) => {
    const d = await device.pick({ mine: keys.mine.map((k) => k.key), theirs: [] });
    return d === 'locked' ? undefined : { priv: d.priv, id: await keyId(d.key) };
  };
  const opened = new Map<string, OpenedMessage>();
  const open = async (partner: string, list: readonly MessageDto[]): Promise<OpenedMessage[]> => {
    const keys = await keysOf(partner);
    const mine = await me(keys);
    return Promise.all(
      list.map(async (m) => {
        const kept = opened.get(m.id);
        if (kept?.text !== undefined) return kept;
        const text = mine ? await openFrom(mine, m, keys) : undefined;
        const o = { id: m.id, at: m.at, mine: m.mine, ...(text === undefined ? {} : { text }) };
        opened.set(m.id, o);
        return o;
      }),
    );
  };
  const seal = async (partner: string, text: string): Promise<SendSealedDto | 'locked' | 'noKeys'> => {
    const keys = await keysOf(partner);
    const sender = await me(keys);
    if (!sender) return 'locked';
    if (!keys.theirs.length) return 'noKeys';
    const nonce = newNonce();
    return { nonce, envelopes: await sealFor(sender, [...keys.theirs, ...keys.mine], { text, partner, nonce }) };
  };
  return { keysOf, me, open, seal };
}
