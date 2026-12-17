// UI-012
import { getCurrentInstance, onBeforeUnmount, type Ref, ref, watch } from 'vue';
import { ApiError } from './http';
import { type MorePhase, NeedsKey, type Photo, type PhotoSource, type ShelfPhase } from './photo-source';

const NEEDS_KEY = Symbol('needsKey');

export function usePhotoList(source: Ref<PhotoSource>) {
  const phase = ref<ShelfPhase>('loading');
  const more = ref<MorePhase>('done');
  const items = ref<Photo[]>([]);
  const srcs = ref<Record<string, string | null>>({});
  // 늦게 온 응답이 새로 고친 목록에 섞이지 않게 부를 때마다 판을 올린다.
  let gen = 0;
  let ids = new Set<string>();
  let scope: string | undefined;
  const drop = (id: string) => {
    const u = srcs.value[id];
    if (u?.startsWith('blob:')) URL.revokeObjectURL(u);
    delete srcs.value[id];
  };
  const release = () => {
    for (const id of Object.keys(srcs.value)) drop(id);
  };
  async function resolve(s: PhotoSource, list: readonly Photo[], my: number): Promise<boolean> {
    let locked = false;
    await Promise.all(
      list
        .filter((p) => !(p.id in srcs.value))
        .map(async (p) => {
          const u = await Promise.resolve(s.src(p)).catch((err: unknown) =>
            err instanceof NeedsKey ? NEEDS_KEY : null,
          );
          if (u === NEEDS_KEY) locked = true;
          else if (my === gen) srcs.value[p.id] = u;
          else if (u?.startsWith('blob:')) URL.revokeObjectURL(u);
        }),
    );
    return !locked;
  }
  const rest = (s: PhotoSource, got: number): MorePhase => (s.page && got >= s.page ? 'idle' : 'done');
  /** 같은 scope로 다시 부르면 보이던 목록을 둔다(stale). 아니면 비우고 불러오는 중. */
  function begin(s: PhotoSource): boolean {
    const next = s.scope ?? s.key;
    const stale = scope === next && phase.value === 'ready' && items.value.length > 0;
    scope = next;
    if (stale) return true;
    phase.value = 'loading';
    release();
    items.value = [];
    return false;
  }
  const failPhase = (err: unknown, stale: boolean): ShelfPhase =>
    err instanceof ApiError && err.code === 'plan.proRequired' ? 'closed' : stale ? 'ready' : 'failed';
  function settle(got: Photo[]) {
    ids = new Set(got.map((p) => p.id));
    for (const id of Object.keys(srcs.value)) if (!ids.has(id)) drop(id);
    items.value = got;
  }
  async function load(s: PhotoSource): Promise<void> {
    const my = ++gen;
    const stale = begin(s);
    let got: Photo[];
    try {
      got = await s.list();
    } catch (err) {
      if (my === gen) phase.value = failPhase(err, stale);
      return;
    }
    if (my !== gen) return;
    settle(got);
    // 첫 불러오기는 다 푼 뒤 한 번에(잠김 깜박임 없이), 다시 부를 때는 보인 채 풀리는 대로.
    const ok = await resolve(s, got, my);
    if (my !== gen) return;
    phase.value = ok ? 'ready' : 'locked';
    if (ok) more.value = rest(s, got.length);
  }
  const canMore = () => phase.value === 'ready' && (more.value === 'idle' || more.value === 'failed');
  /** 다음 쪽. 이미 부르는 중·끝이면 아무것도 안 한다(스크롤 이벤트가 몰려도 요청 하나). */
  async function loadMore(): Promise<void> {
    const s = source.value;
    const last = items.value.at(-1);
    if (!canMore() || !last) return;
    const my = gen;
    more.value = 'loading';
    let got: Photo[];
    try {
      got = await s.list({ after: last.id, offset: items.value.length });
    } catch {
      if (my === gen) more.value = 'failed';
      return;
    }
    if (my !== gen) return;
    // 커서를 못 찾아 offset으로 온 쪽에는 이미 받은 것이 섞일 수 있다.
    const fresh = got.filter((p) => !ids.has(p.id));
    for (const p of fresh) ids.add(p.id);
    items.value.push(...fresh);
    await resolve(s, fresh, my);
    if (my === gen) more.value = rest(s, got.length);
  }
  watch(
    () => source.value.key,
    () => void load(source.value),
    { immediate: true },
  );
  if (getCurrentInstance()) onBeforeUnmount(release);
  return { phase, items, srcs, more, loadMore, reload: () => load(source.value) };
}
