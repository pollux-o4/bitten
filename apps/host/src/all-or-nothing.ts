/** 되돌리기 하나(Memento를 쥔 Command). */
type Undo = () => unknown;

/**
 * 여러 단계를 한 덩어리로 실행한다: 단계마다 되돌리는 법을 등록하고, 중간에 실패하면 등록한 것을 거꾸로 실행한 뒤 원래 오류를 던진다.
 * 되돌리기 하나가 실패해도 나머지는 계속한다.
 */
export async function allOrNothing<T>(work: (onUndo: (undo: Undo) => void) => Promise<T>): Promise<T> {
  const undos: Undo[] = [];
  try {
    return await work((undo) => undos.push(undo));
  } catch (err) {
    for (const undo of undos.reverse()) {
      try {
        await undo();
      } catch {
        // 원래 오류가 원인이다. 되돌리기 실패로 가리지 않는다.
      }
    }
    throw err;
  }
}
