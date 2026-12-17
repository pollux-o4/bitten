// GAL: 갤러리 칸 목록 계산. 화면·고르기·끌기·키보드가 이 결과를 함께 쓴다.
import { clampRatio, t } from '@bitten/ui';
import { galleryGroups, type Stack as ItemStack } from './gallery';
import type { GalleryPhoto } from './gallery-port';

type Stack = ItemStack<GalleryPhoto>;

/**
 * 보이는 칸 목록 — 화면·고르기·끌기·키보드가 함께 쓰는 하나의 기준(SSoT).
 * 칸 하나 = 낱장 하나 또는 접힌 더미 전부. 목록이 바뀔 때 한 번 계산해(O(n)) 그릴 값(index·ids·썸네일·이름·표시)을 칸에 붙여 두므로,
 * 스크롤로 칸이 새로 그려질 때는 찾기·배열 만들기가 없다.
 */
export type Cell = {
  kind: 'one' | 'stack';
  key: string;
  i: number;
  ids: string[];
  stack: Stack;
  srcs: string[];
  label: string;
  fav: boolean;
  comfy: boolean;
  /** 칸 가로/세로 — 낱장·더미 모두 (앞 장) 원본 비율(GAL-001 원본 비율 배치) */
  ratio: number;
  /** 원본이 칸 비율 밖(파노라마·세로 띠)이면 자르지 않고 전부 보인다 */
  whole: boolean;
};
const ratioOf = (a: GalleryPhoto | undefined) => (a?.width && a.height ? a.width / a.height : 1);
/** 칸 비율 평균(묶인 값으로) — 밀도 단계가 한 줄 평균 장 수가 되게 */
function meanRatio(cells: Iterable<Cell>): number {
  let n = 0;
  let sum = 0;
  for (const c of cells) {
    sum += clampRatio(c.ratio);
    n++;
  }
  return n ? sum / n : 1;
}
function cellOf(s: Stack, i: number, thumb: (id: string) => string): Cell {
  const ids = s.items.map((a) => a.id);
  const head = s.items[0];
  const one = ids.length === 1;
  const r = ratioOf(head);
  return {
    kind: one ? 'one' : 'stack',
    key: s.key,
    i,
    ids,
    stack: s,
    srcs: ids.slice(0, one ? 1 : 3).map(thumb),
    label: one ? (head?.prompt ?? '') : t('gallery.stack.open', { count: ids.length }),
    fav: s.items.some((a) => a.favorite),
    comfy: one && head?.origin === 'comfyui',
    ratio: r,
    whole: clampRatio(r) !== r,
  };
}
export function galleryCells(items: readonly GalleryPhoto[], thumb: (id: string) => string) {
  let i = 0;
  const order: string[][] = [];
  const byKey = new Map<string, Cell>();
  const days = galleryGroups(items).map((g) => {
    const cells: Cell[] = [];
    for (const s of g.stacks) {
      const c = cellOf(s, i++, thumb);
      const ids = c.ids;
      cells.push(c);
      byKey.set(s.key, c);
      order.push(ids);
    }
    return { g, cells };
  });
  return { days, order, byKey, ratio: meanRatio(byKey.values()) };
}
