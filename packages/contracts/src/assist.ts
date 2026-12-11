// ASSIST-001 · AI 도우미: OpenAI 호환 LLM 서버 하나에 붙는 채팅. 기본 꺼짐, 연결 확인이 성공한 주소로만 켤 수 있다.
import * as v from 'valibot';

/** GET /api/assist · 키 값은 내보내지 않고 있는지만 알린다. */
export const AssistSettingsDto = v.object({
  enabled: v.boolean(),
  /** LLM 서버 기본 주소(예: http://localhost:11434). 없으면 미설정. */
  url: v.optional(v.string()),
  model: v.optional(v.string()),
  hasKey: v.boolean(),
});
export type AssistSettingsDto = v.InferOutput<typeof AssistSettingsDto>;

/** LLM 서버 주소 규칙 한 곳: 스킴이 없으면 http://, 끝 / 제거, http(s)만. 아니면 undefined. */
export function normalizeLlmUrl(raw: string): string | undefined {
  const text = raw.trim().replace(/\/+$/, '');
  const url = text && !/^[a-z][\w+.-]*:\/\//i.test(text) ? `http://${text}` : text;
  return /^https?:\/\/[^\s/]+/i.test(url) ? url : undefined;
}

const HttpUrl = v.pipe(
  v.string(),
  v.check((raw) => normalizeLlmUrl(raw) !== undefined, 'invalid url'),
  v.transform((raw) => normalizeLlmUrl(raw) as string),
);

/** POST /api/assist/probe · 저장 전 주소 확인. key가 없으면 저장된 키를 쓴다. */
export const AssistProbeDto = v.object({
  url: HttpUrl,
  key: v.optional(v.string()),
});
export type AssistProbeDto = v.InferOutput<typeof AssistProbeDto>;

/** 확인 결과: 서버가 `GET /v1/models`로 알려 준 모델 id 목록. */
export const AssistProbeResultDto = v.object({
  models: v.array(v.string()),
});
export type AssistProbeResultDto = v.InferOutput<typeof AssistProbeResultDto>;

/**
 * PUT /api/assist · 부분 갱신. key: 문자열=교체, null=삭제, 없음=유지.
 * enabled=true는 (갱신 뒤) 주소의 연결 확인이 성공할 때만 받는다. 실패면 409 `assist.unreachable`.
 * url을 지우면 enabled도 false가 된다.
 */
export const PatchAssistDto = v.object({
  enabled: v.optional(v.boolean()),
  url: v.optional(v.nullable(HttpUrl)),
  key: v.optional(v.nullable(v.string())),
  model: v.optional(v.nullable(v.string())),
});
export type PatchAssistDto = v.InferOutput<typeof PatchAssistDto>;

export const AssistMessage = v.object({
  role: v.picklist(['user', 'assistant']),
  content: v.pipe(v.string(), v.maxLength(32_000)),
});
export type AssistMessage = v.InferOutput<typeof AssistMessage>;

/** POST /api/assist/chat → `text/event-stream`. 꺼져 있으면 409 `assist.disabled`. 요청을 끊으면 LLM 요청도 끊는다. */
export const AssistChatDto = v.object({
  messages: v.pipe(v.array(AssistMessage), v.minLength(1), v.maxLength(40)),
});
export type AssistChatDto = v.InferOutput<typeof AssistChatDto>;

/** SSE 한 줄(`data: <json>`)의 본문. 끝은 done 또는 error 하나. */
export const AssistEvent = v.variant('type', [
  v.object({ type: v.literal('delta'), text: v.string() }),
  v.object({ type: v.literal('thinking'), text: v.string() }),
  v.object({ type: v.literal('done') }),
  v.object({ type: v.literal('error'), code: v.picklist(['assist.unreachable', 'assist.failed']) }),
]);
export type AssistEvent = v.InferOutput<typeof AssistEvent>;
