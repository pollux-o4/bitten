// ASSIST-001·003 · AI 도우미: OpenAI 호환 LLM 연결 목록 중 하나에 붙는 채팅. 기본 꺼짐, 연결 확인이 성공한 연결로만 켤 수 있다.
import * as v from 'valibot';
import { Bytes } from './bytes.ts';
import type { ErrorCode } from './errors.ts';

/** LLM 서버 주소 규칙 한 곳: 스킴이 없으면 http://, 끝 / 제거, http(s)만. 아니면 undefined. */
export function normalizeLlmUrl(raw: string): string | undefined {
  const text = raw.trim().replace(/\/+$/, '');
  const url = text && !/^[a-z][\w+.-]*:\/\//i.test(text) ? `http://${text}` : text;
  return /^https?:\/\/[^\s/]+/i.test(url) ? url : undefined;
}

/** ASSIST-003 · 연결 이름 규칙 한 곳: 비면 주소의 호스트(host가 저장할 때 적용). */
export function assistLinkName(name: string | undefined, url: string): string {
  return name?.trim() || new URL(url).host;
}

const HttpUrl = v.pipe(
  v.string(),
  v.check((raw) => normalizeLlmUrl(raw) !== undefined, 'invalid url'),
  v.transform((raw) => normalizeLlmUrl(raw) as string),
);

/** ASSIST-003 · 저장된 키의 표시. 끝 4자만, 짧은 키(12자 미만)는 끝자리 없이 가린다. */
export const assistKeyHint = (key: string) => `••••${key.length >= 12 ? key.slice(-4) : ''}`;

/** ASSIST-003 · 저장한 연결 하나. 키 값은 내보내지 않고 `keyHint`(있으면 저장됨)만 알린다. */
export const AssistLinkDto = v.object({
  id: v.string(),
  /** 늘 채워져 있다(`assistLinkName`). */
  name: v.string(),
  url: v.string(),
  model: v.optional(v.string()),
  keyHint: v.optional(v.string()),
});
export type AssistLinkDto = v.InferOutput<typeof AssistLinkDto>;

/** GET /api/assist · 연결 목록(만든 순서) + 쓰는 연결 하나 + 켜짐. */
export const AssistSettingsDto = v.object({
  enabled: v.boolean(),
  activeId: v.optional(v.string()),
  links: v.array(AssistLinkDto),
});
export type AssistSettingsDto = v.InferOutput<typeof AssistSettingsDto>;

/** ASSIST-001 참여자: GET /api/member/assist · 켜짐과 모델 이름만(연결 주소·키 표시는 방장 것). */
export const AssistBriefDto = v.object({ enabled: v.boolean(), model: v.optional(v.string()) });
export type AssistBriefDto = v.InferOutput<typeof AssistBriefDto>;

const Name = v.pipe(v.string(), v.maxLength(80));

/** POST /api/assist/probes · 저장 전 주소 확인. key가 없으면 linkId 연결의 저장된 키를 쓴다. */
export const AssistProbeDto = v.object({
  url: HttpUrl,
  key: v.optional(v.string()),
  linkId: v.optional(v.string()),
});
export type AssistProbeDto = v.InferOutput<typeof AssistProbeDto>;

/** 확인 결과: 서버가 `GET /v1/models`로 알려 준 모델 id 목록. */
export const AssistProbeResultDto = v.object({
  models: v.array(v.string()),
});
export type AssistProbeResultDto = v.InferOutput<typeof AssistProbeResultDto>;

/** POST /api/assist/links → AssistLinkDto · 저장 전 연결 확인, 실패면 409 — 닿지 않음 `assist.unreachable` · 키 거절 `assist.keyRejected` · OpenAI 호환 아님 `assist.notCompatible`. */
export const CreateAssistLinkDto = v.object({
  name: v.optional(Name),
  url: HttpUrl,
  key: v.optional(v.string()),
  model: v.optional(v.string()),
});
export type CreateAssistLinkDto = v.InferOutput<typeof CreateAssistLinkDto>;

/** PATCH /api/assist/links/:id → AssistLinkDto · 값=교체 · null=지움 · 없음=유지. 주소·키가 바뀌면 다시 확인. */
export const PatchAssistLinkDto = v.object({
  name: v.optional(Name),
  url: v.optional(HttpUrl),
  key: v.optional(v.nullable(v.string())),
  model: v.optional(v.nullable(v.string())),
});
export type PatchAssistLinkDto = v.InferOutput<typeof PatchAssistLinkDto>;

/**
 * PUT /api/assist · 쓰는 연결 고르기·켜기. 없는 id는 404.
 * 결과가 켜짐이면 쓰는 연결을 다시 확인한다(실패·연결 없음 409 `assist.unreachable`).
 */
export const PatchAssistDto = v.object({
  enabled: v.optional(v.boolean()),
  activeId: v.optional(v.string()),
});
export type PatchAssistDto = v.InferOutput<typeof PatchAssistDto>;

/** ASSIST-001 · 대화 한도: 한 요청에 보내는 말 개수·말 길이. web이 자를 때도 이 값을 쓴다. */
/** ASSIST-001 연결 확인(`/v1/models`) 제한. 키 인증을 거치는 클라우드 서버는 5~7초 걸리기도 한다(실측). web은 여기에 여유를 더해 기다린다. */
export const ASSIST_PROBE_TIMEOUT_MS = 20_000;

export const ASSIST_CHAT = { messages: 40, content: 32_000 } as const;
/** ASSIST-001 참여자 한도: 사람마다 1분에 보낼 수 있는 대화 수(방장 LLM을 혼자 차지하지 않게). 넘치면 429 `assist.busy`. */
export const ASSIST_MEMBER_PER_MINUTE = 10;

/** ASSIST-002 · 사진 한도(한 요청 합계). host가 긴 변·용량을 이 값으로 다시 맞춘다. */
export const ASSIST_IMAGE = { max: 4, edge: 1024, bytes: 1024 * 1024 } as const;
/** 대화 본문(protobuf) 상한: 사진 합계 + 말(UTF-16 한 칸 ≤ UTF-8 3바이트) + 틀 여유. */
export const ASSIST_BODY_MAX =
  ASSIST_IMAGE.max * ASSIST_IMAGE.bytes + ASSIST_CHAT.messages * ASSIST_CHAT.content * 3 + 64 * 1024;

/** 갤러리 그림은 id만(host가 원본에서 줄인다), 기기 파일은 줄인 바이트(본문은 assistChatWire, ADR-0028). 원격 주소는 받지 않는다. */
export const ASSIST_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const AssistImage = v.variant('kind', [
  v.object({ kind: v.literal('asset'), id: v.pipe(v.string(), v.minLength(1), v.maxLength(200)) }),
  v.object({
    kind: v.literal('data'),
    type: v.picklist(ASSIST_IMAGE_TYPES),
    bytes: Bytes(ASSIST_IMAGE.bytes),
  }),
]);
export type AssistImage = v.InferOutput<typeof AssistImage>;

export const AssistMessage = v.pipe(
  v.object({
    role: v.picklist(['user', 'assistant']),
    content: v.pipe(v.string(), v.maxLength(ASSIST_CHAT.content)),
    images: v.optional(v.pipe(v.array(AssistImage), v.maxLength(ASSIST_IMAGE.max))),
  }),
  v.check((m) => m.role === 'user' || !m.images?.length, 'images are user-only'),
);
export type AssistMessage = v.InferOutput<typeof AssistMessage>;

/** POST /api/assist/chat(본문 assistChatWire) → `text/event-stream`. 꺼져 있으면 409 `assist.disabled`. 요청을 끊으면 LLM 요청도 끊는다. */
export const AssistChatDto = v.object({
  messages: v.pipe(
    v.array(AssistMessage),
    v.minLength(1),
    v.maxLength(ASSIST_CHAT.messages),
    v.check((ms) => ms.reduce((n, m) => n + (m.images?.length ?? 0), 0) <= ASSIST_IMAGE.max, 'too many images'),
  ),
});
export type AssistChatDto = v.InferOutput<typeof AssistChatDto>;

/** 스트림 도중 오류 코드. 문구는 다른 오류처럼 공통 오류 표(ErrorCode)로 찾는다. */
export const ASSIST_STREAM_ERRORS = [
  'assist.unreachable',
  'assist.keyRejected',
  'assist.failed',
] as const satisfies readonly ErrorCode[];

/** SSE 한 줄(`data: <json>`)의 본문. 끝은 done 또는 error 하나. */
export const AssistEvent = v.variant('type', [
  v.object({ type: v.literal('delta'), text: v.string() }),
  v.object({ type: v.literal('thinking'), text: v.string() }),
  v.object({ type: v.literal('done') }),
  v.object({ type: v.literal('error'), code: v.picklist(ASSIST_STREAM_ERRORS) }),
]);
export type AssistEvent = v.InferOutput<typeof AssistEvent>;
