// NOTI-002: 웹 푸시 라우트. 방장(/api/push/*)과 참여자(/api/member/push/*)가 같은 처리기를 쓴다.
import { API, PushSubscriptionDto } from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { deleteSubscription, upsertSubscription } from '../push/subscriptions.ts';
import { getOrCreateVapidKeys } from '../push/vapid.ts';

function whoId(who: { kind: string; member?: { id: string } }): string {
  if (who.kind === 'owner') return 'owner';
  if (who.kind === 'member' && who.member) return who.member.id;
  throw new HttpError(403, 'forbidden', 'share.notAllowed');
}

const makePushRoutes = (keyPath: string, listPath: string, itemPath: string): Route[] => [
  route('GET', keyPath, ({ deps }) => ({
    json: { key: getOrCreateVapidKeys(deps.store, deps.now).publicKey },
  })),
  route('POST', listPath, async ({ deps, who, req }) => {
    const dto = parseDto(PushSubscriptionDto, await readJson(req));
    return {
      status: 201,
      json: upsertSubscription(deps.store, whoId(who), dto, deps.now),
    };
  }),
  route('DELETE', itemPath, ({ deps, who, params }) => {
    const ok = deleteSubscription(deps.store, whoId(who), params.id ?? '');
    if (!ok) throw new HttpError(404, 'subscription not found', 'asset.notFound');
    return { status: 204 };
  }),
];

export const pushRoutes: readonly Route[] = [
  ...makePushRoutes(API.pushKey, API.pushSubscriptions, API.pushSubscription),
  ...makePushRoutes(API.memberPushKey, API.memberPushSubscriptions, API.memberPushSubscription),
];
