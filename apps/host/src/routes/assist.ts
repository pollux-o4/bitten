// ASSIST-001 · AI 도우미 설정·연결 확인·채팅 라우트.

import { API, AssistChatDto, AssistProbeDto, PatchAssistDto } from '@bitten/contracts';
import { getAssistSettings, prepareAssistChat, probeAssist, updateAssistSettings } from '../assist.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const assistRoutes: Route[] = [
  route('GET', API.assist, ({ deps }) => ({ json: getAssistSettings(deps.store) })),
  route('POST', API.assistProbe, async ({ deps, req }) => {
    const dto = parseDto(AssistProbeDto, await readJson(req));
    return { json: await probeAssist(dto, deps.store, deps.assistFetch) };
  }),
  route('PUT', API.assist, async ({ deps, req }) => {
    const dto = parseDto(PatchAssistDto, await readJson(req));
    return { json: await updateAssistSettings(dto, deps.store, deps.assistFetch, deps.now) };
  }),
  route('POST', API.assistChat, async ({ deps, req }) => {
    const dto = parseDto(AssistChatDto, await readJson(req));
    return prepareAssistChat(dto, deps.store, deps.assistFetch);
  }),
];
