// 갤러리 자산(GAL-) 라우트.

import { AssetFileSize, AssetIdsDto, AssetLocation, PatchAssetDto } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';

export const assetsRoutes: Route[] = [
  route('GET', '/api/assets', ({ assets, url, req }) => {
    const raw = url.searchParams.get('location');
    const location = raw === null ? 'library' : parseDto(AssetLocation, raw);
    return { json: assets.list(location, req) };
  }),

  route('PATCH', '/api/assets/:id', async ({ assets, params, req }) => {
    const dto = parseDto(PatchAssetDto, await readJson(req));
    return { json: assets.patch(params.id ?? '', dto, req) };
  }),

  route('DELETE', '/api/assets/:id', ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    assets.trash([id]);
    return { status: 204 };
  }),

  route('POST', '/api/assets/:id/restore', ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    const [restored] = assets.restore([id]);
    return { json: restored };
  }),

  route('POST', '/api/assets/trash', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    assets.trash(dto.ids);
    return { status: 204 };
  }),

  route('POST', '/api/assets/restore', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: assets.restore(dto.ids) };
  }),

  route('POST', '/api/assets/purge', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.purge(dto.ids);
    return { status: 204 };
  }),

  route('POST', '/api/assets/empty-trash', async ({ assets }) => {
    await assets.emptyTrash();
    return { status: 204 };
  }),

  route('POST', '/api/assets/children', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: { count: assets.childrenCount(dto.ids) } };
  }),

  route('POST', '/api/assets/vault', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.vault(dto.ids, req);
    return { status: 204 };
  }),

  route('POST', '/api/assets/unvault', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.unvault(dto.ids, req);
    return { status: 204 };
  }),

  route('GET', '/api/assets/:id/file', async ({ assets, renditions, params, url, req }) => {
    const rendition = renditions[parseDto(AssetFileSize, url.searchParams.get('size') ?? 'original')];
    // 권한(비밀 폴더 잠금)은 크기와 무관하게 같은 정문(assets.file)에서만 판정한다.
    const { etag: base, read } = await assets.open(params.id ?? '', req);
    const etag = rendition.etag(base);
    // 바뀌지 않았으면 본문 없이(디스크도 읽지 않고) 304. no-cache라 매번 묻지만 같은 사진은 다시 받지 않는다.
    if (req.headers['if-none-match'] === etag) return { status: 304 };
    const { bytes: file, type } = await rendition.render(read, etag);
    return { file, type, cache: 'private, no-cache', etag };
  }),
];
