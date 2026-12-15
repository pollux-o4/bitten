// WF-002: 워크플로 미리 읽기 — 처음 여는 워크플로도 기다리지 않게 읽은 결과 저장소를 뒤에서 채운다.

/**
 * 받은 워크플로를 뒤에서 하나씩 읽는다. 읽기는 숨은 브라우저 하나가 차례로 하므로(ADR-0009) 한 번에 하나만 돌려
 * 사용자가 누른 읽기가 뒤에 오래 줄 서지 않게 한다. 같은 id는 줄에 한 번만 서고(읽는 중인 것도), 실패는 넘어간다(열 때 다시 읽는다).
 * 이미 읽어 둔 것은 저장소에서 바로 나오므로 다시 받아도 싸다.
 */
export function createWorkflowWarmer(read: (id: string) => Promise<unknown>) {
  const pending = new Set<string>();
  let running: Promise<void> | undefined;
  let current: string | undefined;
  async function drain(): Promise<void> {
    for (let id = first(); id !== undefined; id = first()) {
      pending.delete(id);
      current = id;
      await read(id).catch(() => undefined);
    }
    current = undefined;
    running = undefined;
  }
  const first = () => pending.values().next().value;
  return {
    warm(ids: readonly string[]): Promise<void> {
      for (const id of ids) if (id !== current) pending.add(id);
      running ??= drain();
      return running;
    },
  };
}
