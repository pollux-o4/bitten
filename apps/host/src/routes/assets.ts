// 갤러리 자산(GAL-) 라우트.

import {
  API,
  type AssetDto,
  AssetFileSize,
  AssetIdsDto,
  type AssetListItemDto,
  AssetLocation,
  PatchAssetDto,
} from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { type ListFilters, listQuery, pageOf } from '../listing.ts';
import { renditionsFor } from '../renditions.ts';

/** PERF-001: 목록 응답에서 화면이 쓰지 않는 jobId와 기본값을 생략한다(O(n)). */
function toAssetListItem({ jobId: _j, favorite, location, ...rest }: AssetDto): AssetListItemDto {
  return {
    ...rest,
    ...(favorite ? { favorite: true } : {}),
    ...(location === 'library' ? {} : { location }),
  };
}

/** 내 갤러리 `only=` 거르기(목록 골격은 공용 갤러리와 같다). */
const ASSET_FILTERS: ListFilters<AssetDto, 'favorite'> = { favorite: (a) => a.favorite };
const ASSET_FILTER_NAMES = Object.keys(ASSET_FILTERS) as Array<keyof typeof ASSET_FILTERS>;

export const assetsRoutes: Route[] = [
  route('GET', API.assets, ({ assets, url, req }) => {
    const raw = url.searchParams.get('location');
    const location = raw === null ? 'library' : parseDto(AssetLocation, raw);
    const query = listQuery(url.searchParams, ASSET_FILTER_NAMES);
    return { json: pageOf(assets.list(location, req), query, ASSET_FILTERS).map(toAssetListItem) };
  }),

  route('PATCH', API.asset, async ({ assets, params, req }) => {
    const dto = parseDto(PatchAssetDto, await readJson(req));
    return { json: assets.patch(params.id ?? '', dto, req) };
  }),

  route('DELETE', API.asset, ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    assets.trash([id]);
    return { status: 204 };
  }),

  route('POST', API.assetRestore, ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    const [restored] = assets.restore([id]);
    return { json: restored };
  }),

  route('POST', API.assetsTrash, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    assets.trash(dto.ids);
    return { status: 204 };
  }),

  route('POST', API.assetsRestore, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: assets.restore(dto.ids) };
  }),

  route('POST', API.assetsPurge, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.purge(dto.ids);
    return { status: 204 };
  }),

  route('POST', API.assetsEmptyTrash, async ({ assets }) => {
    await assets.emptyTrash();
    return { status: 204 };
  }),

  route('POST', API.assetsChildren, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: { count: assets.childrenCount(dto.ids) } };
  }),

  route('POST', API.assetsVault, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.vault(dto.ids, req);
    return { status: 204 };
  }),

  route('POST', API.assetsUnvault, async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.unvault(dto.ids, req);
    return { status: 204 };
  }),

  route('GET', API.assetFile, async ({ assets, renditions, params, url, req }) => {
    const size = parseDto(AssetFileSize, url.searchParams.get('size') ?? 'original');
    // 권한(비밀 폴더 잠금)은 크기와 무관하게 같은 정문(assets.file)에서만 판정한다.
    const { etag: base, read } = await assets.open(params.id ?? '', req);
    const rendition = renditionsFor(assets.require(params.id ?? '', req), renditions)[size];
    const etag = rendition.etag(base);
    // 바뀌지 않았으면 본문 없이(디스크도 읽지 않고) 304. no-cache라 매번 묻지만 같은 사진은 다시 받지 않는다.
    if (req.headers['if-none-match'] === etag) return { status: 304 };
    const { bytes: file, type } = await rendition.render(read, etag);
    return { file, type, cache: 'private, no-cache', etag };
  }),
];
