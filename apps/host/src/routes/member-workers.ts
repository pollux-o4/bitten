// SHARE-018 33~35: 참여자 일꾼 제공·승인·회수 라우트.
import { API, MemberWorkerOfferDto } from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import {
  approveMemberWorker,
  deleteMemberWorker,
  listMemberWorkers,
  offerMemberWorker,
} from '../member-worker.ts';
import { actorOf } from '../share-actor.ts';

function requireMember(who: Parameters<typeof actorOf>[0]): { id: string; name: string } {
  const actor = actorOf(who);
  if (actor.host) throw new HttpError(401, 'member session required', 'share.memberOnly');
  return { id: actor.id, name: actor.name ?? '' };
}

export const memberWorkersRoutes: Route[] = [
  route('GET', API.memberWorkers, ({ deps, who }) => {
    const member = requireMember(who);
    return { json: listMemberWorkers(deps, member.id) };
  }),
  route('POST', API.memberWorkers, async ({ deps, who, req }) => {
    const member = requireMember(who);
    const dto = parseDto(MemberWorkerOfferDto, await readJson(req));
    return { status: 201, json: await offerMemberWorker(deps, member, dto) };
  }),
  route('DELETE', API.memberWorker, ({ deps, who, params }) => {
    const member = requireMember(who);
    deleteMemberWorker(deps, params.id ?? '', member.id);
    return { status: 204 };
  }),
  route('GET', API.shareWorkers, ({ deps }) => ({
    json: listMemberWorkers(deps),
  })),
  route('PUT', API.shareWorkerApproval, async ({ deps, params }) => ({
    json: await approveMemberWorker(deps, params.id ?? ''),
  })),
  route('DELETE', API.shareWorker, ({ deps, params }) => {
    deleteMemberWorker(deps, params.id ?? '');
    return { status: 204 };
  }),
];
