// SHARE-018: 방 연결·위임 실행·참여자 일꾼 API 얇은 층(http.ts request 재사용).
import {
  API,
  apiPath,
  type JobDto,
  type LinkDto,
  type LinkInviteCreateDto,
  type LinkInviteResultDto,
  type LinkOwnerRunDto,
  type LinkQuotaDto,
  type LinkResourceDto,
  type LinkSettingsDto,
  type LinkWorkflowDto,
  type MemberWorkerDto,
  type MemberWorkerOfferDto,
} from '@bitten/contracts';
import { request } from './http';

export const linkApi = {
  list: () => request<LinkDto[]>(API.shareLinks),
  createInvite: (dto?: LinkInviteCreateDto) => request<LinkInviteResultDto>(API.shareLinkInvites, 'POST', dto ?? {}),
  join: (code: string) => request<LinkDto>(API.shareLinks, 'POST', { code }),
  approve: (id: string) => request<LinkDto>(apiPath(API.shareLinkApproval, { id }), 'PUT'),
  patch: (id: string, dto: LinkSettingsDto) => request<LinkDto>(apiPath(API.shareLink, { id }), 'PATCH', dto),
  remove: (id: string) => request<void>(apiPath(API.shareLink, { id }), 'DELETE'),
  setQuota: (id: string, quota: LinkQuotaDto) => request<void>(apiPath(API.shareLinkQuota, { id }), 'PUT', quota),
  setPublished: (id: string, customIds: string[]) =>
    request<void>(apiPath(API.shareLinkPublished, { id }), 'PUT', { customIds }),
  workflows: (id: string) => request<LinkWorkflowDto[]>(apiPath(API.shareLinkWorkflows, { id })),
  resources: (id: string) => request<LinkResourceDto[]>(apiPath(API.shareLinkResources, { id })),
  run: (id: string, dto: LinkOwnerRunDto) => request<JobDto[]>(apiPath(API.shareLinkRuns, { id }), 'POST', dto),
};

export const memberWorkerApi = {
  list: () => request<MemberWorkerDto[]>(API.memberWorkers),
  offer: (dto: MemberWorkerOfferDto) => request<MemberWorkerDto>(API.memberWorkers, 'POST', dto),
  remove: (id: string) => request<void>(apiPath(API.memberWorker, { id }), 'DELETE'),
};
