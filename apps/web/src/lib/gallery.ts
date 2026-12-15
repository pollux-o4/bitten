// GAL: 갤러리 묶음 — 같은 프롬프트로 잇달아 만든 결과를 한 더미로 접는다(사진 앱 연사 묶음).
import { dayGroups } from './format';

type Item = { id: string; prompt: string; createdAt: number };

/** 같은 더미로 볼 최대 시간 간격. 한 번 생성 요청의 변형들은 몇 분 안에 잇달아 나온다. */
export const STACK_GAP_MS = 15 * 60_000;

export type Stack<T> = { key: string; items: T[] };

/**
 * 최신순 입력에서 같은 프롬프트 결과를 묶는다. 모델만 바꾼 비교도 한 더미다. O(n), 프롬프트별 열린 더미 하나를 Map으로 찾는다.
 * 여러 요청을 번갈아 돌리면 결과가 섞여 나오므로 이웃이 아니어도 묶되, 더미의 마지막 장과 gap 안일 때만 잇는다.
 * 프롬프트가 비어 있으면 서로 무관한 사진이므로 묶지 않는다.
 * key는 '프롬프트 + 그 날짜 안에서 몇 번째 더미'라 앞 장이 지워져도 바뀌지 않는다(펼친 상태가 유지된다).
 */
export function stacks<T extends Item>(items: readonly T[], gap = STACK_GAP_MS): Stack<T>[] {
  const out: Stack<T>[] = [];
  const open = new Map<string, Stack<T>>();
  const runs = new Map<string, number>();
  for (const it of items) {
    const prompt = it.prompt.trim();
    const s = prompt ? open.get(prompt) : undefined;
    const prev = s?.items.at(-1);
    const diff = prev ? prev.createdAt - it.createdAt : -1;
    if (s && diff >= 0 && diff <= gap) {
      s.items.push(it);
      continue;
    }
    const n = runs.get(prompt) ?? 0;
    const fresh = { key: prompt ? `${prompt}#${n}` : `id:${it.id}`, items: [it] };
    out.push(fresh);
    if (prompt) {
      open.set(prompt, fresh);
      runs.set(prompt, n + 1);
    }
  }
  return out;
}

/** 날짜 묶음 안에 더미를 둔다. 더미는 날짜를 넘지 않는다. key에 날짜 묶음을 붙여 같은 프롬프트가 여러 날에 있어도 겹치지 않게 한다(화면 칸 key). */
export const galleryGroups = <T extends Item>(items: readonly T[], now = Date.now()) =>
  dayGroups(items, now).map((g) => ({
    label: g.label,
    stacks: stacks(g.items).map((s) => ({ ...s, key: `${g.label}|${s.key}` })),
  }));
