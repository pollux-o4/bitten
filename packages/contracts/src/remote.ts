// UI-008
import * as v from 'valibot';

/** missing = 설치 안 됨 · stopped = 설치됐지만 꺼짐·로그인 전 · running = tailnet에 연결됨. */
export const TailscaleState = v.picklist(['missing', 'stopped', 'running']);
export type TailscaleState = v.InferOutput<typeof TailscaleState>;

// SHARE-014
export const SERVE_PORT_DEFAULT = 41873;

export const RemoteDto = v.object({
  tailscale: TailscaleState,
  /** `tailscale serve`로 tailnet에 연 HTTPS 주소. 열지 않았으면 없다. */
  url: v.optional(v.string()),
  // SHARE-014
  port: v.optional(v.number()),
  /** 이 PC의 tailnet IPv4. 함께 쓰기 접근 규칙(SHARE-002)이 실행 중에 쓴다. */
  ip: v.optional(v.string()),
  // SHARE-001 3
  funnel: v.optional(v.boolean()),
  // RELAY-001
  relay: v.optional(v.object({ url: v.string(), key: v.string() })),
});
export type RemoteDto = v.InferOutput<typeof RemoteDto>;
