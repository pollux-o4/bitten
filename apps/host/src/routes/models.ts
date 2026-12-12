import {
  API,
  ModelDownloadCancelDto,
  ModelDownloadDto,
  type ModelDto,
  ModelLinkDto,
  parseModelFileQuery,
} from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { MODEL_PRESETS } from '../jobs/catalog.ts';
import { kindsOf, pageOf } from '../model-catalog.ts';
import { setLink } from '../model-links.ts';

export const modelsRoutes: Route[] = [
  route('POST', API.modelDownload, async ({ deps, params, req }) => {
    const dto = parseDto(ModelDownloadDto, await readJson(req));
    return { status: 202, json: await deps.modelDownloads.start(params.id ?? '', dto) };
  }),
  route('POST', API.modelDownloadCancel, async ({ deps, params, req }) => {
    const dto = parseDto(ModelDownloadCancelDto, await readJson(req));
    deps.modelDownloads.cancel(params.id ?? '', dto);
    return { status: 204 };
  }),
  route('PUT', API.modelLinks, async ({ deps, params, req }) => {
    const id = params.id ?? '';
    if (!deps.engines.get(id)) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    const dto = parseDto(ModelLinkDto, await readJson(req));
    setLink(deps.store, id, dto.name, dto.file);
    return { status: 204 };
  }),
  route('GET', API.modelDownloads, async ({ deps }) => ({ json: deps.modelDownloads.list() })),

  route('GET', API.models, async ({ deps }) => {
    const lists = await Promise.all(deps.engines.list().map((e) => e.models().catch(() => [] as readonly string[])));
    const ids = [...new Set(lists.flat())];
    const models: ModelDto[] = ids.map((id) => MODEL_PRESETS[id] ?? { id, label: id, steps: 8 });
    return { json: models };
  }),

  route('GET', API.modelKinds, async ({ catalog }) => ({ json: kindsOf(await catalog()) })),
  route('GET', API.modelFiles, async ({ catalog, url }) => ({
    json: pageOf(await catalog(), parseModelFileQuery(url.searchParams)),
  })),
];
