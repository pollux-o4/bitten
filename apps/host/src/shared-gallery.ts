// SHARE-006: 공용 갤러리. 판정은 domain(sharedCopy·canUnpublish), 여기는 저장·잠금·감사 조립만.
// 사본은 참여자 기기가 봉인본을 풀어 보낸 평문 그림이다(host가 봉인본을 열지 않는다, SHARE-008).
import { randomBytes } from 'node:crypto';
import type { PublishSharedDto, SharedItemDto } from '@bitten/contracts';
import { canUnpublish, sharedCopy } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { imageInfo } from './image.ts';
import { type ListFilters, type ListQuery, pageOf } from './listing.ts';
import type { PlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import type { AuditRecord, SharedImageRecord, SharedItemRecord } from './share-records.ts';
import type { Store } from './store.ts';

/** 방장의 고정 id(참여자 id는 무작위 토큰이라 겹치지 않는다). */
const HOST_ID = 'host';
interface Actor {
  readonly id: string;
  readonly host: boolean;
  readonly name?: string;
}
const actorOf = (who: Who): Actor => {
  if (who.kind === 'member') return { id: who.member.id, host: false, name: who.member.name };
  if (who.kind === 'owner') return { id: HOST_ID, host: true };
  throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
};

/** SHARE-007 5: 나간 사람으로 남긴 사본의 주인. 이름은 지운다. */
const GONE_ID = 'gone';

/** SHARE-007 5: 그 사람이 올린 공용 사본을 내리거나 이름 없이 남긴다. 호출자 트랜잭션 안에서 부른다. O(공용 항목 수). */
export function releaseShared(
  store: Pick<Store, 'sharedItems' | 'sharedImages'>,
  owner: string,
  mode: 'remove' | 'anonymize',
): void {
  for (const r of store.sharedItems.list()) {
    if (r.owner !== owner) continue;
    if (mode === 'anonymize') {
      const { name: _name, ...rest } = r;
      store.sharedItems.save({ ...rest, owner: GONE_ID });
    } else {
      store.sharedItems.remove(r.id);
      store.sharedImages.remove(r.id);
    }
  }
}

/** `only=` 거르기 이름. 판정은 요청한 사람마다 list()가 만든다. */
export const SHARED_FILTERS = ['mine'] as const;
export type SharedFilter = (typeof SHARED_FILTERS)[number];

interface Deps {
  store: Store;
  now: () => number;
  plan: PlanService;
  note: (kind: AuditRecord['kind'], member?: string, ref?: string) => void;
}

export function createSharedGallery({ store, now, plan, note }: Deps) {
  const notFound = () => new HttpError(404, 'shared item not found', 'asset.notFound');
  const toDto = (r: SharedItemRecord, me: Actor): SharedItemDto => ({
    id: r.id,
    createdAt: r.createdAt,
    ...(r.name !== undefined ? { name: r.name } : {}),
    host: r.owner === HOST_ID,
    mine: r.owner === me.id,
    removable: canUnpublish(me, r.owner),
    ...(r.settings ? { settings: r.settings } : {}),
  });

  return {
    /** 6·10: 방 사람 모두가 본다. 방장 Pro가 끝나면 402. */
    list(who: Who, q: ListQuery<SharedFilter>): SharedItemDto[] {
      const me = actorOf(who);
      plan.require('share');
      const filters: ListFilters<SharedItemRecord, SharedFilter> = { mine: (r) => r.owner === me.id };
      return pageOf(store.sharedItems.list(), q, filters).map((r) => toDto(r, me));
    },

    /** 1~3·5: 동의 있을 때만, 설정값은 고른 때만. 그림이 아니면 415. */
    publish(who: Who, dto: PublishSharedDto): SharedItemDto {
      const me = actorOf(who);
      plan.require('share');
      const copy = sharedCopy(
        { image: dto.image, settings: dto.settings ?? {} },
        { agreed: dto.agreed, withSettings: dto.settings !== undefined },
      );
      if ('rejected' in copy) throw new HttpError(400, 'consent required', 'request.invalid');
      const info = imageInfo(copy.ok.image);
      if (!info) throw new HttpError(415, 'not an image', 'upload.type');
      const id = randomBytes(16).toString('base64url');
      const record: SharedItemRecord = {
        id,
        createdAt: now(),
        owner: me.id,
        type: info.type,
        ...(me.name !== undefined ? { name: me.name } : {}),
        ...(copy.ok.settings ? { settings: copy.ok.settings } : {}),
      };
      // 목록은 메타만 읽도록 그림은 따로 둔다(목록 비용이 그림 크기에 비례하지 않게).
      const blob: SharedImageRecord = {
        id,
        createdAt: record.createdAt,
        data: Buffer.from(dto.image).toString('base64url'),
      };
      store.transaction(() => {
        store.sharedImages.save(blob);
        store.sharedItems.save(record);
      });
      note('publish', me.host ? undefined : me.id, id);
      return toDto(record, me);
    },

    /** 7·8: 올린 사람·방장만. 공유 사본만 지우고 봉인본은 그대로. Pro가 끝나도 내리기는 된다. */
    unpublish(who: Who, id: string): void {
      const me = actorOf(who);
      const r = store.sharedItems.get(id);
      if (!r) throw notFound();
      if (!canUnpublish(me, r.owner)) throw new HttpError(403, 'only owner or host can unpublish', 'share.notAllowed');
      store.transaction(() => {
        store.sharedItems.remove(id);
        store.sharedImages.remove(id);
      });
      note('unpublish', me.host ? undefined : me.id, id);
    },

    file(who: Who, id: string): { file: Uint8Array; type: string } {
      actorOf(who);
      plan.require('share');
      const r = store.sharedItems.get(id);
      const blob = r && store.sharedImages.get(id);
      if (!r || !blob) throw notFound();
      return { file: Buffer.from(blob.data, 'base64url'), type: `image/${r.type}` };
    },
  };
}
export type SharedGallery = ReturnType<typeof createSharedGallery>;
