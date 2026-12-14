// ADR-0028: 바이트 필드 검증 정본. protobuf로 풀린 그림 바이트를 DTO 단계에서 같은 규칙으로 잰다.
import * as v from 'valibot';

/** 비어 있지 않고 max 바이트 이하인 바이트. */
export const Bytes = (max: number) =>
  v.pipe(
    v.custom<Uint8Array>((x) => x instanceof Uint8Array, 'bytes expected'),
    v.check((b) => b.byteLength > 0 && b.byteLength <= max, `bytes must be 1..${max}`),
  );
