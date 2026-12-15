// WF-003 편집 흐름: 편집 시작 → 초안(끌기·자동 정리·되돌리기 + 기본값) → 저장/취소. 화면은 이 상태만 그린다.
import type { PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import { computed, onBeforeUnmount, onMounted, type Ref, ref, toRef } from 'vue';
import { useBusy } from './busy';
import { useLayoutDraft } from './layoutDraft';

/** 서버와 주고받는 부분(store가 구현, 테스트는 가짜). */
export interface LayoutPort {
  arrange(id: string): Promise<PlacementDto | undefined>;
  save(id: string, req: SaveLayoutDto): Promise<WorkflowDetailDto | undefined>;
  reload(id: string): Promise<unknown>;
}

const NUDGE = 1;
const NUDGE_BIG = 10;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * workflow가 바뀌면(저장·다시 열기) 초안은 그 파일 기준으로 비워진다(useLayoutDraft).
 * 저장 실패(409 = 연 뒤 ComfyUI에서 바뀜 등)는 failed로 알리고 편집은 이어 간다.
 * 저장 안 한 변경이 있으면 창 닫기·뒤로 가기를 묻는다.
 * defaults: 파일 값과 다른 지금 값(저장하면 기본값이 된다). 값 상태의 주인은 화면(runValues)이다.
 */
export function useLayoutEditor(
  workflow: Ref<WorkflowDetailDto>,
  focus: Ref<string>,
  port: LayoutPort,
  defaults: () => Record<string, unknown>,
) {
  const draft = useLayoutDraft(toRef(() => workflow.value.layout));
  const busy = useBusy<'arrange' | 'save'>();
  const editing = ref(false);
  const failed = ref(false);
  /** 늘 때마다 지도가 화면에 맞춘다(자동 정리 뒤). */
  const fitTick = ref(0);
  /** 저장할 것: 옮긴 배치 또는 파일과 다른 값. */
  const dirty = computed(() => draft.dirty.value || Object.keys(defaults()).length > 0);
  /** 저장 안 한 변경이 있는지: 있으면 화면이 나가기 전에 묻는다. */
  const pending = () => editing.value && dirty.value;

  async function arrange() {
    const p = await busy.during('arrange', () => port.arrange(workflow.value.id));
    if (!p) return;
    draft.replace(p);
    fitTick.value++;
  }
  async function save() {
    failed.value = false;
    const w = workflow.value;
    const values = defaults();
    const req = {
      modified: w.modified,
      placement: draft.placement(),
      ...(Object.keys(values).length ? { values } : {}),
    };
    const d = await busy.during('save', () => port.save(w.id, req));
    if (d) editing.value = false;
    else failed.value = true;
  }
  function cancel() {
    draft.discard();
    editing.value = false;
    failed.value = false;
  }
  async function reopen() {
    failed.value = false;
    await port.reload(workflow.value.id);
  }
  function nudge(e: KeyboardEvent, dir: [number, number]) {
    const n = draft.layout.value?.nodes.find((x) => x.id === focus.value);
    if (!n) return false;
    const d = e.shiftKey ? NUDGE_BIG : NUDGE;
    if (!e.repeat) draft.begin();
    draft.move({ nodes: [[n.id, n.x + dir[0] * d, n.y + dir[1] * d]] });
    return true;
  }
  // ⌘/Ctrl 조합 명령표: z(⇧이면 redo) · y
  function modCommand(k: string, shift: boolean): (() => unknown) | undefined {
    if (k === 'z') return shift ? draft.redo : draft.undo;
    return k === 'y' ? draft.redo : undefined;
  }
  function plainCommand(e: KeyboardEvent): (() => unknown) | undefined {
    if (e.key === 'Escape') return cancel;
    const dir = ARROWS[e.key];
    return dir ? () => nudge(e, dir) : undefined;
  }
  /** 편집 단축키: ⌘/Ctrl+Z · ⇧⌘Z/Ctrl+Y · Esc · 화살표(Shift = 10). 처리하면 기본 동작을 막는다. */
  function key(e: KeyboardEvent) {
    if (!editing.value) return;
    const mod = e.ctrlKey || e.metaKey;
    const cmd = mod ? modCommand(e.key.toLowerCase(), e.shiftKey) : plainCommand(e);
    // nudge는 고른 노드가 없으면 false: 화살표를 페이지 스크롤에 돌려준다.
    if (cmd && cmd() !== false) e.preventDefault();
  }

  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (pending()) e.preventDefault();
  };
  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));

  return { draft, dirty, editing, failed, fitTick, busy, arrange, save, cancel, reopen, key, pending };
}
