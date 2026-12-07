// WF-003 배치 편집 흐름: 편집 시작 → 초안(끌기·자동 정리·되돌리기) → 저장/취소. 화면은 이 상태만 그린다.
import type { PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import { onBeforeUnmount, onMounted, type Ref, ref, toRef } from 'vue';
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
 */
export function useLayoutEditor(workflow: Ref<WorkflowDetailDto>, focus: Ref<string>, port: LayoutPort) {
  const draft = useLayoutDraft(toRef(() => workflow.value.layout));
  const busy = useBusy<'arrange' | 'save'>();
  const editing = ref(false);
  const failed = ref(false);
  /** 늘 때마다 지도가 화면에 맞춘다(자동 정리 뒤). */
  const fitTick = ref(0);
  const pending = () => editing.value && draft.dirty.value;

  async function arrange() {
    const p = await busy.during('arrange', () => port.arrange(workflow.value.id));
    if (!p) return;
    draft.replace(p);
    fitTick.value++;
  }
  async function save() {
    failed.value = false;
    const w = workflow.value;
    const d = await busy.during('save', () => port.save(w.id, { modified: w.modified, placement: draft.placement() }));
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
  /** 화면을 떠나도 되는지(저장 안 한 변경이 있으면 묻는다). */
  const confirmLeave = (ask: (msg: string) => boolean = (m) => window.confirm(m)) =>
    !pending() || ask('저장하지 않은 배치 변경이 있어요. 버리고 나갈까요?');

  function nudge(e: KeyboardEvent, dir: [number, number]) {
    const n = draft.layout.value?.nodes.find((x) => x.id === focus.value);
    if (!n) return false;
    const d = e.shiftKey ? NUDGE_BIG : NUDGE;
    if (!e.repeat) draft.begin();
    draft.move({ nodes: [[n.id, n.x + dir[0] * d, n.y + dir[1] * d]] });
    return true;
  }
  /** 편집 단축키: ⌘/Ctrl+Z · ⇧⌘Z/Ctrl+Y · Esc · 화살표(Shift = 10). 처리하면 기본 동작을 막는다. */
  function key(e: KeyboardEvent) {
    if (!editing.value) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const dir = ARROWS[e.key];
    const cmd: (() => unknown) | undefined = mod
      ? k === 'z'
        ? e.shiftKey
          ? draft.redo
          : draft.undo
        : k === 'y'
          ? draft.redo
          : undefined
      : e.key === 'Escape'
        ? cancel
        : dir
          ? () => nudge(e, dir)
          : undefined;
    // nudge는 고른 노드가 없으면 false: 화살표를 페이지 스크롤에 돌려준다.
    if (cmd && cmd() !== false) e.preventDefault();
  }

  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (pending()) e.preventDefault();
  };
  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));

  return { draft, editing, failed, fitTick, busy, arrange, save, cancel, reopen, key, confirmLeave };
}
