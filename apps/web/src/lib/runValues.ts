import type { WorkflowDetailDto, WorkflowOptionDto } from '@bitten/contracts';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import { changedValues, initialValues } from './options';

type Values = Record<string, unknown>;
type Options = readonly WorkflowOptionDto[];

export function carryValues(values: Readonly<Values>, before: Options, after: Options): Values {
  return initialValues(after, undefined, changedValues(values, before));
}

// WF-002
export function useRunValues(
  workflow: Ref<WorkflowDetailDto>,
  load: (id: string, values: Values) => Promise<WorkflowDetailDto | undefined>,
  onSwitch: () => void,
) {
  const values = ref<Values>(initialValues(workflow.value.options));
  const reshaped = shallowRef<WorkflowDetailDto>();
  const view = computed(() => reshaped.value ?? workflow.value);

  watch(workflow, (next, prev) => {
    const before = view.value === next ? prev.options : view.value.options;
    reshaped.value = undefined;
    if (next.id === prev.id) values.value = carryValues(values.value, before, next.options);
    else {
      values.value = initialValues(next.options);
      onSwitch();
    }
  });

  let asked = 0;
  watch(
    () => JSON.stringify((view.value.shape ?? []).map((k) => [k, values.value[k]])),
    async () => {
      const turn = ++asked;
      const { id } = workflow.value;
      const picked = changes();
      const next = await load(id, picked);
      // 새 모양을 읽지 못했으면 지금 칸을 그대로 둔다(실행할 때 까닭을 알린다).
      if (!next || next.blocked || turn !== asked || id !== workflow.value.id) return;
      adopt(next);
    },
  );

  /** 새로 읽은 상세(모양이 바뀜·확장 단추 결과)를 보기로 삼고, 고친 값은 지킨다. */
  function adopt(next: WorkflowDetailDto, extra: Values = {}) {
    if (next.id !== workflow.value.id) return;
    const before = view.value.options;
    reshaped.value = next;
    values.value = {
      ...carryValues(values.value, before, next.options),
      ...pick(values.value, next.shape ?? []),
      ...extra,
    };
  }

  const changes = () => changedValues(values.value, [...view.value.options, ...workflow.value.options]);
  return { values, view, changes, adopt };
}

const pick = (from: Readonly<Values>, keys: readonly string[]): Values =>
  Object.fromEntries(keys.filter((k) => k in from).map((k) => [k, from[k]]));
