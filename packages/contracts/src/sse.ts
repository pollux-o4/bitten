// Server-Sent Events 틀 한 곳: host(LLM 스트림 읽기·web으로 쓰기)와 web(host 스트림 읽기)이 같은 규칙을 쓴다.

/** 한 이벤트를 SSE 한 덩어리로. */
export const sseFrame = (data: unknown): string => `data: ${JSON.stringify(data)}\n\n`;

/**
 * 조각난 SSE 글을 이어 받아 완성된 이벤트의 data만 꺼낸다(주석·다른 필드는 버린다).
 * 남은 반쪽만 들고 있어 조각마다 새 글자만 훑는다: 전체 O(n), 기억 O(가장 긴 이벤트).
 */
export function createSseDecoder() {
  let rest = '';
  const take = (block: string) =>
    block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
  const drain = (blocks: string[]) => blocks.map(take).filter(Boolean);
  return {
    push(chunk: string): string[] {
      const blocks = (rest + chunk).split(/\r?\n\r?\n/);
      rest = blocks.pop() ?? '';
      return drain(blocks);
    },
    /** 스트림 끝: 빈 줄 없이 끝난 마지막 이벤트까지. */
    end(): string[] {
      const last = rest;
      rest = '';
      return drain([last]);
    },
  };
}
