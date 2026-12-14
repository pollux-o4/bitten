import type { GenPort } from './gen-port';

/**
 * 홈 골조의 정본. 칸 배치는 계정·그림 유무로 바뀌지 않고, 연결 안내만 예외다.
 * - connect: 엔진이 하나도 없을 때 방장에게만 연결 안내(엔진 연결은 방장 PC 일).
 * - results: 결과 칸(만드는 중 → 마지막 그림 → 빈 칸)과 「최근」 줄. 연결 안내가 홈을 차지할 때만 뺀다.
 * - engineOff: 연결 안내가 없는데 켜진 엔진이 없으면 상태 칸에 '꺼짐'을 위험으로.
 */
export function homeLayout(role: GenPort['role'], s: { loaded: boolean; registered: number; up: number }) {
  const connect = role === 'owner' && s.loaded && s.registered === 0;
  return { connect, results: !connect, engineOff: s.loaded && !connect && s.up === 0 };
}

/**
 * 결과 자리와 「최근」이 그림을 나눠 갖는 규칙 하나(SSoT): 만드는 중이 아니면 첫 그림은 결과 자리 몫, 나머지가 최근.
 * 한 번 훑고 끝난다(O(limit)).
 */
export function sharePictures<T>(
  pictures: readonly T[],
  busy: boolean,
  limit = 8,
): { latest: T | undefined; recent: T[] } {
  const latest = busy ? undefined : pictures[0];
  const from = latest ? 1 : 0;
  return { latest, recent: pictures.slice(from, from + limit) };
}

/** 마지막 성공보다 늦은 실패 하나: 그 뒤에 이미 잘 만들었으면 지난 실패는 지금 상황이 아니다. O(n), 배열 펼침 없음. */
export function lastFailure<J extends { status: string; createdAt: number }>(jobs: readonly J[]): J | undefined {
  let lastDone = 0;
  for (const j of jobs) if (j.status === 'done' && j.createdAt > lastDone) lastDone = j.createdAt;
  return jobs.find((j) => j.status === 'failed' && j.createdAt > lastDone);
}
