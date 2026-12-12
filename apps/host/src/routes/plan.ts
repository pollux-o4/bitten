// LIC-001·REP-001 · 이용 등급 라우트: 본문 검증 → 서비스 한 줄.
import { API, PatchPlanDto } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const planRoutes: Route[] = [
  route('GET', API.plan, ({ plan }) => ({ json: plan.get() })),
  route('PUT', API.plan, async ({ plan, req }) => ({ json: plan.update(parseDto(PatchPlanDto, await readJson(req))) })),
];
