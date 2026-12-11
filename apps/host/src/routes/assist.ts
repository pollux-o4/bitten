// ASSIST-001 · AI 도우미 라우트: 본문 검증 → 서비스 한 줄.

import { API, AssistChatDto, AssistProbeDto, PatchAssistDto } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const assistRoutes: Route[] = [
  route('GET', API.assist, ({ assist }) => ({ json: assist.get() })),
  route('PUT', API.assist, async ({ assist, req }) => ({
    json: await assist.update(parseDto(PatchAssistDto, await readJson(req))),
  })),
  route('POST', API.assistProbe, async ({ assist, req }) => ({
    json: await assist.probe(parseDto(AssistProbeDto, await readJson(req))),
  })),
  route('POST', API.assistChat, async ({ assist, req }) => ({
    sse: assist.chat(parseDto(AssistChatDto, await readJson(req))),
  })),
];
