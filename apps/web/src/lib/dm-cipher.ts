import { keyId, type MessageDto, type SendSealedDto } from '@bitten/contracts';
import type { Ref } from 'vue';
import type { DmDeviceSource } from './dm-device';
import { type DmKey, newNonce, openFrom, sealFor, withIds } from './dm-seal';
import type { SharedGalleryApi } from './share-api';

/** 풀어 본 글. text가 없으면 이 기기에서 열 수 없는 글(열쇠 없음·검증 실패). */
export interface OpenedMessage {
  id: string;
  at: number;
  mine: boolean;
  text?: string;
  /** 보낼 글(이 기기에만): 보내는 중이거나 실패해 다시 보낼 수 있다. host 목록에 들어오면 사라진다. */
  state?: 'sending' | 'failed';
}
type ThreadKeys = { partner: string; mine: DmKey[]; theirs: DmKey[] };

/**
 * SHARE-011 이 기기의 암호 창구(Facade, ADR-0029): 대화 열쇠 찾기·봉하기·풀기. 화면 상태는 모른다.
 * - 상대 열쇠는 대화마다 한 번 가져온다. 상대 열쇠가 아직 없으면 기억하지 않아, 상대가 등록하면 다음 시도에 바로 보낸다.
 * - 푼 글은 id로 기억한다: 새 글 확인 때 새 글만 푼다(n개 다시 풀기 → 새 글 수만큼). 못 푼 글은 다음에 다시 시도.
 */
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
  /** 상대 모든 기기와 내 다른 기기에 봉한다. 못 봉하면 까닭('locked' | 'noKeys'). */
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
