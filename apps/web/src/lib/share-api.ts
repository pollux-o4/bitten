// SHARE-001: 함께 쓰기 host 클라이언트. 참여자 화면은 상태 코드(401·409·410·503)로 갈래가 나뉘어 코드를 그대로 돌려준다.
import {
  API,
  apiPath,
  type JobDto,
  type MemberMeDto,
  type MemberRunDto,
  type MemberWorkflowDto,
  type ShareInviteDto,
  type ShareStateDto,
} from '@bitten/contracts';

export class ShareError extends Error {
  constructor(readonly status: number) {
    super(`share ${status}`);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    await res.body?.cancel(); // 읽지 않은 오류 본문이 요청을 열어 두지 않게
    throw new ShareError(res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** 제공자(이 PC 주인) 쪽. */
export const shareApi = {
  state: () => req<ShareStateDto>('GET', API.share),
  enable: (enabled: boolean) => req<void>('PUT', API.shareEnabled, { enabled }),
  publish: (customIds: string[]) => req<void>('PUT', API.sharePublished, { customIds }),
  invite: () => req<ShareInviteDto>('POST', API.shareInvites),
  pause: (id: string, paused: boolean) => req<void>('POST', apiPath(API.sharePause, { id }), { paused }),
  kick: (id: string) => req<void>('POST', apiPath(API.shareKick, { id })),
};

/** 참여자 쪽. 세션은 HttpOnly 쿠키라 화면은 들어왔다는 표시만 기억한다. */
export const memberApi = {
  join: (code: string, name: string) => req<MemberMeDto>('POST', API.shareJoin, { code, name }),
  me: () => req<MemberMeDto>('GET', API.memberMe),
  workflows: () => req<MemberWorkflowDto[]>('GET', API.memberWorkflows),
  run: (dto: MemberRunDto) => req<JobDto[]>('POST', API.memberRuns, dto),
  jobs: () => req<JobDto[]>('GET', API.memberJobs),
  fileUrl: (id: string) => apiPath(API.memberAssetFile, { id }),
};

/** 초대 링크: 이 화면을 보낸 주소(tailnet HTTPS) + 1회용 코드. */
export const inviteUrl = (code: string, origin = location.origin) => `${origin}/#join/${code}`;

const JOINED = 'bitten-member';
/** 이 브라우저가 참여자로 열리는가: 초대 링크로 왔거나 이미 들어온 적이 있다. */
export function memberEntry(hash = location.hash): { code?: string } | undefined {
  const m = /^#join\/([\w-]{16,128})$/.exec(hash);
  if (m?.[1]) return { code: m[1] };
  try {
    return localStorage.getItem(JOINED) ? {} : undefined;
  } catch {
    return undefined;
  }
}
export function markJoined(joined: boolean): void {
  try {
    if (joined) localStorage.setItem(JOINED, '1');
    else localStorage.removeItem(JOINED);
  } catch {
    // 기억 실패: 다음에 링크로 다시 들어오면 된다.
  }
}
/** "{host}님": 이 PC의 이름(tailnet 주소의 첫 조각). */
export const hostName = (hostname = location.hostname) => hostname.split('.')[0] || hostname;
