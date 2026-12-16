// JOB-001: 엔진(ComfyUI) 실행 기록의 메시지에서 사람이 읽을 실패 까닭 한 줄을 뽑는다.
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** `['execution_error', {node_type, exception_message|exception_type}]`를 찾아 "노드: 까닭"으로. 없으면 undefined. O(n). */
export function executionErrorText(messages: ReadonlyArray<unknown>): string | undefined {
  for (const m of messages) {
    if (!Array.isArray(m) || m[0] !== 'execution_error' || !m[1] || typeof m[1] !== 'object') continue;
    const p = m[1] as Record<string, unknown>;
    const why = text(p.exception_message) || text(p.exception_type);
    if (!why) continue;
    const node = text(p.node_type);
    return node ? `${node}: ${why}` : why;
  }
  return undefined;
}

const LEGACY_SEPARATOR = '; ';
const parsePart = (part: string): unknown => {
  try {
    return JSON.parse(part);
  } catch {
    return undefined;
  }
};

/** 예전에 메시지 전체를 JSON으로 이어 붙여 저장한 까닭도 같은 한 줄로 읽는다. 해당 없으면 그대로. */
export function readableEngineError(raw: string): string {
  if (!raw.includes('"execution_error"')) return raw;
  return executionErrorText(raw.split(LEGACY_SEPARATOR).map(parsePart)) ?? raw;
}
