// WF-003
import type { PlacementDto, SaveLayoutDto, WorkflowDetailDto } from '@bitten/contracts';
import { computed, onBeforeUnmount, onMounted, type Ref, ref, toRef } from 'vue';
import { useBusy } from './busy';
import { useLayoutDraft } from './layoutDraft';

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

export function useLayoutEditor(
  workflow: Ref<WorkflowDetailDto>,
  focus: Ref<string>,
  port: LayoutPort,
  defaults: () => Record<string, unknown>,
  scope?: Ref<string>,
) {
  const draft = useLayoutDraft(
    toRef(() => workflow.value.layout),
    scope,
  );
  const busy = useBusy<'arrange' | 'save'>();
  const editing = ref(false);
  const failed = ref(false);
  const fitTick = ref(0);
  const dirty = computed(() => draft.dirty.value || Object.keys(defaults()).length > 0);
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
    const n = draft.view.value?.nodes.find((x) => x.id === focus.value);
    if (!n) return false;
    const d = e.shiftKey ? NUDGE_BIG : NUDGE;
    if (!e.repeat) draft.begin();
    draft.move({ nodes: [[n.id, n.x + dir[0] * d, n.y + dir[1] * d]] });
    return true;
  }
  function modCommand(k: string, shift: boolean): (() => unknown) | undefined {
    if (k === 'z') return shift ? draft.redo : draft.undo;
    return k === 'y' ? draft.redo : undefined;
  }
  function plainCommand(e: KeyboardEvent): (() => unknown) | undefined {
    if (e.key === 'Escape') return cancel;
    const dir = ARROWS[e.key];
    return dir ? () => nudge(e, dir) : undefined;
  }
  function key(e: KeyboardEvent) {
    if (!editing.value) return;
    const mod = e.ctrlKey || e.metaKey;
    const cmd = mod ? modCommand(e.key.toLowerCase(), e.shiftKey) : plainCommand(e);
    // 고른 노드가 없으면 화살표 스크롤을 유지.
    if (cmd && cmd() !== false) e.preventDefault();
  }

  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (pending()) e.preventDefault();
  };
  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));

  return { draft, dirty, editing, failed, fitTick, busy, arrange, save, cancel, reopen, key, pending };
}
