// ASSIST-001·003 · AI 도우미 라우트: 본문 검증 → 서비스 한 줄.

import {
  API,
  ASSIST_BODY_MAX,
  AssistProbeDto,
  CreateAssistLinkDto,
  PatchAssistDto,
  PatchAssistLinkDto,
} from '@bitten/contracts';
import { assistChatWire } from '@bitten/contracts/wire';
import { parseDto, type Route, readJson, readWire, route } from '../http/route.ts';

export const assistRoutes: Route[] = [
  route('GET', API.assist, ({ assist }) => ({ json: assist.get() })),
  route('PUT', API.assist, async ({ assist, req }) => ({
    json: await assist.update(parseDto(PatchAssistDto, await readJson(req))),
  })),
  route('POST', API.assistLinks, async ({ assist, req }) => ({
    json: await assist.createLink(parseDto(CreateAssistLinkDto, await readJson(req))),
  })),
  route('PATCH', API.assistLink, async ({ assist, req, params }) => ({
    json: await assist.patchLink(params.id ?? '', parseDto(PatchAssistLinkDto, await readJson(req))),
  })),
  route('DELETE', API.assistLink, ({ assist, params }) => {
    assist.removeLink(params.id ?? '');
    return { status: 204 };
  }),
  route('POST', API.assistProbe, async ({ assist, req }) => ({
    json: await assist.probe(parseDto(AssistProbeDto, await readJson(req))),
  })),
  route('POST', API.assistChat, async ({ assist, req }) => ({
    sse: await assist.chat(await readWire(req, assistChatWire, ASSIST_BODY_MAX)),
  })),
];
