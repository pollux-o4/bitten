// SHARE-006: 공용 갤러리 라우트. 방장(/api/share/gallery)과 참여자(/api/member/gallery)가 같은 처리기를 쓴다.
import { API, PublishSharedDto, SHARED_BODY_MAX } from '@bitten/contracts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { listQuery } from '../listing.ts';
import { SHARED_FILTERS } from '../shared-gallery.ts';

const galleryRoutes = (list: string, item: string, file: string): Route[] => [
  route('GET', list, ({ gallery, who, url }) => ({
    json: gallery.list(who, listQuery(url.searchParams, SHARED_FILTERS)),
  })),
  route('POST', list, async ({ gallery, who, req }) => ({
    status: 201,
    json: gallery.publish(who, parseDto(PublishSharedDto, await readJson(req, SHARED_BODY_MAX))),
  })),
  route('DELETE', item, ({ gallery, who, params }) => {
    gallery.unpublish(who, params.id ?? '');
    return { status: 204 };
  }),
  route('GET', file, ({ gallery, who, params }) => ({
    ...gallery.file(who, params.id ?? ''),
    cache: 'private, no-store',
  })),
];

export const sharedGalleryRoutes: Route[] = [
  ...galleryRoutes(API.sharedGallery, API.sharedItem, API.sharedItemFile),
  ...galleryRoutes(API.memberGallery, API.memberGalleryItem, API.memberGalleryItemFile),
];
