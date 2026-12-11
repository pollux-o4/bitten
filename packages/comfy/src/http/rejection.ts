// ComfyUI POST /prompt 거절 본문에서 사람이 읽을 수 있는 사유를 뽑는다.
const MAX_NODE_ERRORS = 3;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** details가 비어 있거나 message에 이미 들어 있으면 생략한다. */
function withDetails(message: string, details: unknown): string {
  if (typeof details !== 'string' || details.trim() === '' || message.includes(details)) return message;
  return `${message}(${details})`;
}

function collectNodeErrors(nodeErrors: unknown): string[] {
  if (!isRecord(nodeErrors)) return [];
  const items: string[] = [];
  for (const [id, rawNode] of Object.entries(nodeErrors)) {
    if (!isRecord(rawNode) || !Array.isArray(rawNode.errors) || rawNode.errors.length === 0) continue;
    const prefix =
      typeof rawNode.class_type === 'string' && rawNode.class_type ? `${rawNode.class_type} #${id}` : `#${id}`;
    for (const rawErr of rawNode.errors) {
      if (!isRecord(rawErr) || typeof rawErr.message !== 'string' || !rawErr.message) continue;
      items.push(`${prefix}: ${withDetails(rawErr.message, rawErr.details)}`);
    }
  }
  return items;
}

export function rejectionMessage(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined;

  const nodeItems = collectNodeErrors(body.node_errors);
  if (nodeItems.length > 0) {
    const head = nodeItems.slice(0, MAX_NODE_ERRORS).join(' · ');
    return nodeItems.length > MAX_NODE_ERRORS ? `${head} 외 ${nodeItems.length - MAX_NODE_ERRORS}개` : head;
  }

  const err = body.error;
  if (typeof err === 'string') return err || undefined;
  if (isRecord(err) && typeof err.message === 'string' && err.message) {
    return withDetails(err.message, err.details);
  }
  return undefined;
}
