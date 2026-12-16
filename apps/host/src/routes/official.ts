// 공식 템플릿 목록·썸네일·동기화 라우트.

import { API, OfficialSizesDto, OfficialSyncDto } from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { createOfficialService } from '../official.ts';
import { thumbType } from '../official-source.ts';

export const officialRoutes: Route[] = [
  route('GET', API.official, async ({ deps, params }) => {
    const official = createOfficialService({
      engines: deps.engines,
      store: deps.store,
      sourceFor: deps.templateSourceFor,
    });
    return { json: await official.list(params.id ?? '') };
  }),

  // 공식 템플릿 썸네일: 엔진 /templates/<file>을 대신 받아 준다(휴대폰은 엔진에 직접 닿지 않는다). 그림 파일만.
  route('GET', API.officialThumb, async ({ deps, params }) => {
    const id = params.id ?? '';
    const file = params.file ?? '';
    const type = thumbType(file);
    if (!deps.engines.get(id)) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    if (!type) throw new HttpError(400, `invalid thumbnail: ${file}`, 'request.invalid');
    const bytes = await deps.templateSourceFor(id).fetch(file);
    return { file: bytes, type, cache: 'public, max-age=86400' };
  }),

  route('POST', API.officialSync, async ({ deps, params, req }) => {
    const dto = parseDto(OfficialSyncDto, await readJson(req));
    const official = createOfficialService({
      engines: deps.engines,
      store: deps.store,
      sourceFor: deps.templateSourceFor,
    });
    return { json: await official.sync(params.id ?? '', dto.paths) };
  }),

  route('POST', API.officialSizes, async ({ deps, params, req }) => {
    const dto = parseDto(OfficialSizesDto, await readJson(req));
    const official = createOfficialService({
      engines: deps.engines,
      store: deps.store,
      sourceFor: deps.templateSourceFor,
    });
    return { json: await official.sizes(params.id ?? '', dto.path) };
  }),
];
