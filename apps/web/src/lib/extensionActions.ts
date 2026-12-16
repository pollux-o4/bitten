// WF-004 · ADR-0033: 확장 단추 누르기와 비춘 대화창. 결과(상세·값·층·알림)를 한 곳에서 반영한다.
import type { SurfaceNodeDto, WorkflowActDto, WorkflowActResultDto, WorkflowDetailDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { readonly, ref, shallowRef } from 'vue';
import { api } from './api';
import { notify } from './toast';

type Values = Record<string, unknown>;
const INPUT_PAUSE_MS = 400;
type Step = { action: string } | { event: Extract<WorkflowActDto, { event: unknown }>['event'] };

export interface ActionHost {
  id: () => string;
  /** 이번 실행 값(파일 값과 다른 칸). */
  changes: () => Values;
  adopt: (detail: WorkflowDetailDto, values: Values) => void;
}

export function useExtensionActions(host: ActionHost, send = api.workflowAct) {
  /** 누르는 중인 단추(누를 자리). 대화창 손은 'surface'. */
  const busy = ref<string>();
  const error = ref<{ action: string; text: string }>();
  const layers = shallowRef<readonly SurfaceNodeDto[]>([]);

  function apply(out: WorkflowActResultDto) {
    host.adopt(out.detail, out.values);
    layers.value = out.layers;
    for (const n of out.notices) notify({ message: n });
    if (out.gone) notify({ message: t('workflow.surface.gone') });
  }

  async function step(key: string, s: Step) {
    busy.value = key;
    error.value = undefined;
    try {
      const out = await send(host.id(), { values: host.changes(), ...s } as WorkflowActDto);
      apply(out);
      if (out.error) error.value = { action: key, text: out.error };
    } catch (err) {
      error.value = { action: key, text: err instanceof Error ? err.message : String(err) };
    } finally {
      busy.value = undefined;
    }
  }
  /** 손은 차례대로 보낸다(엔진 화면은 하나). */
  let tail: Promise<void> = Promise.resolve();
  const queue = (key: string, s: Step) => (tail = tail.then(() => step(key, s)));

  // 글 입력은 칸마다 모았다가 잠시 멈추면, 또는 누르기·닫기 직전에 보낸다(확장이 누를 때 칸 값을 읽으므로).
  const drafts = new Map<number, string | boolean>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  function flush() {
    clearTimeout(timer);
    for (const [id, value] of drafts) queue('surface', { event: { id, type: 'input', value } });
    drafts.clear();
  }
  type Touch = Extract<Step, { event: unknown }>['event'];
  function touch(event: Touch) {
    if (event.type === 'input' && event.value !== undefined) {
      drafts.set(event.id, event.value);
      clearTimeout(timer);
      timer = setTimeout(flush, typeof event.value === 'boolean' ? 0 : INPUT_PAUSE_MS);
      return tail;
    }
    flush();
    // 닫기는 시트를 바로 내리고 엔진 화면에도 전한다.
    if (event.type === 'close') layers.value = [];
    return queue('surface', { event });
  }

  return {
    busy: readonly(busy),
    error: readonly(error),
    layers,
    press: (action: string) => (busy.value ? tail : queue(action, { action })),
    touch,
  };
}
