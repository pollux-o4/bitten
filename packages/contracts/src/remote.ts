// UI-008 · 원격 접속: 이 PC의 Tailscale 상태. GET /api/remote → RemoteDto.
import * as v from 'valibot';

/** missing = 설치 안 됨 · stopped = 설치됐지만 꺼짐·로그인 전 · running = tailnet에 연결됨. */
export const TailscaleState = v.picklist(['missing', 'stopped', 'running']);
export type TailscaleState = v.InferOutput<typeof TailscaleState>;

/** SHARE-012: bitten이 `tailscale serve`로 여는 HTTPS 포트 기본값. 흔한 개발·홈서버 포트와 겹치지 않는 bitten 전용 번호. 바꿀 때는 host 설정 `BITTEN_SERVE_PORT`. */
export const SERVE_PORT_DEFAULT = 41873;

export const RemoteDto = v.object({
  tailscale: TailscaleState,
  /** `tailscale serve`로 tailnet에 연 HTTPS 주소. 열지 않았으면 없다. */
  url: v.optional(v.string()),
  /** SHARE-012: host가 찾는 serve HTTPS 포트(설정값). 접근 규칙이 이 포트 하나만 연다. */
  port: v.optional(v.number()),
  /** 이 PC의 tailnet IPv4. 함께 쓰기 접근 규칙(SHARE-002)이 실행 중에 쓴다. */
  ip: v.optional(v.string()),
  /** 공개 인터넷(funnel)에 열려 있음. 켜져 있으면 함께 쓰기를 막는다(SHARE-001 3). */
  funnel: v.optional(v.boolean()),
});
export type RemoteDto = v.InferOutput<typeof RemoteDto>;
