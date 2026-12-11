import type { WorkflowDetailDto, WorkflowOptionDto } from '@bitten/contracts';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import { changedValues, initialValues } from './options';

type Values = Record<string, unknown>;
type Options = readonly WorkflowOptionDto[];

/** 옵션이 바뀌어도 사람이 고친 값은 지키고, 손대지 않은 값은 새 저장값을 따른다. 사라진 칸의 값은 버린다. */
export function carryValues(values: Readonly<Values>, before: Options, after: Options): Values {
  return initialValues(after, undefined, changedValues(values, before));
}

/**
 * WF-002 이번 실행 값. 입력 칸 구성이 바뀌는 값(동적 콤보)을 고르면 그 모양을 다시 받아 잇고,
 * ComfyUI에서 저장한 내용이 들어오면 손대지 않은 값만 새 값으로 바꾼다.
 */
export function useRunValues(
  workflow: Ref<WorkflowDetailDto>,
  load: (id: string, values: Values) => Promise<WorkflowDetailDto | undefined>,
  onSwitch: () => void,
) {
  const values = ref<Values>(initialValues(workflow.value.options));
  const reshaped = shallowRef<WorkflowDetailDto>();
  /** 지금 모양의 워크플로. 지도·값 목록은 이것을 그린다. */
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
      const before = view.value.options;
      reshaped.value = next;
      values.value = { ...carryValues(values.value, before, next.options), ...pick(values.value, next.shape ?? []) };
    },
  );

  /** 파일에 저장된 값과 다른 값(실행할 때 보낸다). 새로 생긴 칸은 그 칸의 처음 값과 견준다. */
  const changes = () => changedValues(values.value, [...view.value.options, ...workflow.value.options]);
  return { values, view, changes };
}

const pick = (from: Readonly<Values>, keys: readonly string[]): Values =>
  Object.fromEntries(keys.filter((k) => k in from).map((k) => [k, from[k]]));
