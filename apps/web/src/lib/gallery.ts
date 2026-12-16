// GAL
import { dayGroups } from './format';

type Item = { id: string; prompt: string; createdAt: number };

export const STACK_GAP_MS = 15 * 60_000;

export type Stack<T> = { key: string; items: T[] };

/** key에 순번을 붙여 앞 장이 지워져도 펼친 상태가 유지되게 한다. */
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

/** key에 날짜를 붙여 다른 날의 같은 프롬프트와 겹치지 않게 한다. */
export const galleryGroups = <T extends Item>(items: readonly T[], now = Date.now()) =>
  dayGroups(items, now).map((g) => ({
    label: g.label,
    stacks: stacks(g.items).map((s) => ({ ...s, key: `${g.label}|${s.key}` })),
  }));
