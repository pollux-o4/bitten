// GAL: 갤러리 칸 목록 계산. 화면·고르기·끌기·키보드가 이 결과를 함께 쓴다.
import { t } from '@bitten/ui';
import { galleryGroups, type Stack as ItemStack } from './gallery';
import type { state as hostState } from './store/state';

type Item = (typeof hostState)['assets'][number];
type Stack = ItemStack<Item>;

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
};
export function galleryCells(items: readonly Item[], thumb: (id: string) => string) {
  let i = 0;
  const order: string[][] = [];
  const byKey = new Map<string, Cell>();
  const days = galleryGroups(items).map((g) => {
    const cells: Cell[] = [];
    for (const s of g.stacks) {
      const ids = s.items.map((a) => a.id);
      const head = s.items[0];
      const kind = ids.length > 1 ? 'stack' : 'one';
      const c: Cell = {
        kind,
        key: s.key,
        i: i++,
        ids,
        stack: s,
        srcs: ids.slice(0, kind === 'stack' ? 3 : 1).map(thumb),
        label: kind === 'stack' ? t('gallery.stack.open', { count: ids.length }) : (head?.prompt ?? ''),
        fav: s.items.some((a) => a.favorite),
        comfy: kind === 'one' && head?.origin === 'comfyui',
      };
      cells.push(c);
      byKey.set(s.key, c);
      order.push(ids);
    }
    return { g, cells };
  });
  return { days, order, byKey };
}
