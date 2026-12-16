// GAL-001 6: 참여자 정리 상태(즐겨찾기·휴지통). 그림은 봉인본 그대로 두고 id와 때만 다룬다.
import { type MemberShelfActDto, type MemberShelfDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import { HttpError } from './errors.ts';

export interface MemberShelf {
  favorites?: string[];
  /** 휴지통 id → 옮긴 때(ms). */
  trash?: Record<string, number>;
}
/** 바뀐 정리 상태와 봉인본까지 지울 id. */
export interface ShelfChange {
  shelf: MemberShelf;
  purge: string[];
}

const DAY_MS = 86_400_000;

/** 휴지통에서 빼고 즐겨찾기에서도 뺀다(영구 삭제 공용). */
function drop(shelf: MemberShelf, gone: readonly string[]): ShelfChange {
  const out = new Set(gone);
  const trash = Object.fromEntries(Object.entries(shelf.trash ?? {}).filter(([id]) => !out.has(id)));
  return { shelf: { favorites: (shelf.favorites ?? []).filter((id) => !out.has(id)), trash }, purge: [...gone] };
}

/** 동작 하나. 자기 결과가 아닌 id가 섞이면 아무것도 바꾸지 않고 404(남의 것은 없는 것처럼). */
export function shelfAct(
  shelf: MemberShelf,
  dto: MemberShelfActDto,
  owned: (id: string) => boolean,
  now: number,
): ShelfChange {
  if (!dto.ids.every(owned)) throw new HttpError(404, 'asset not found', 'asset.notFound');
  const favorites = new Set(shelf.favorites ?? []);
  const trash = { ...shelf.trash };
  switch (dto.act) {
    case 'favorite':
      for (const id of dto.ids) favorites.add(id);
      break;
    case 'unfavorite':
      for (const id of dto.ids) favorites.delete(id);
      break;
    case 'trash':
      for (const id of dto.ids) trash[id] ??= now;
      break;
    case 'restore':
      for (const id of dto.ids) delete trash[id];
      break;
    case 'purge':
      return drop(
        shelf,
        dto.ids.filter((id) => id in trash),
      );
  }
  return { shelf: { favorites: [...favorites], trash }, purge: [] };
}

/** 읽을 때 정리: 보관 기간이 지난 휴지통 항목은 영구 삭제. */
export function shelfExpire(shelf: MemberShelf, now: number): ShelfChange {
  const cutoff = now - TRASH_RETENTION_DAYS * DAY_MS;
  return drop(
    shelf,
    Object.entries(shelf.trash ?? {})
      .filter(([, at]) => at < cutoff)
      .map(([id]) => id),
  );
}

export const shelfDto = (shelf: MemberShelf): MemberShelfDto => ({
  favorites: shelf.favorites ?? [],
  trash: Object.entries(shelf.trash ?? {}).map(([id, at]) => ({ id, at })),
});
