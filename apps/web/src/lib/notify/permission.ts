// NOTI-002: 알림 권한 상태와 「언제 묻나」. 브라우저·저장소를 모르는 순수 함수(시간·환경은 인자로).

export type NotifyState = 'unsupported' | 'needs-install' | 'denied' | 'on' | 'off';
/** 앱 안 질문을 띄우는 진입 지점. settings는 늘 열려 있는 길이라 묻지 않고 바로 켠다. */
export type AskEntry = 'generate' | 'feed' | 'invite';

export interface NotifyEnv {
  push: boolean;
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
}

export function stateOf(env: NotifyEnv): NotifyState {
  // 판정 순서가 곧 우선순위. iOS·iPadOS 사파리는 홈 화면 앱에서만 Push를 내놓아 설치가 먼저다.
  if (env.ios && !env.standalone) return 'needs-install';
  if (!env.push) return 'unsupported';
  if (env.permission === 'denied') return 'denied';
  return env.permission === 'granted' && env.subscribed ? 'on' : 'off';
}

export const REST_MS = 7 * 86_400_000;

export interface AskLog {
  asked: AskEntry[];
  restUntil: number;
}
const EMPTY_LOG: AskLog = { asked: [], restUntil: 0 };

export const shouldAsk = (entry: AskEntry, state: NotifyState, log: AskLog, now: number): boolean =>
  state === 'off' && now >= log.restUntil && !log.asked.includes(entry);

export type AskAnswer = 'yes' | 'later';

/** 답 하나 → 다음 기록. 「나중에」는 모든 지점을 쉬게 하고, 어느 답이든 그 지점은 다시 묻지 않는다. */
export function answered(log: AskLog, entry: AskEntry, answer: AskAnswer, now: number): AskLog {
  const asked = log.asked.includes(entry) ? log.asked : [...log.asked, entry];
  return { asked, restUntil: answer === 'later' ? now + REST_MS : log.restUntil };
}

export function parseLog(raw: string | null): AskLog {
  try {
    const v = JSON.parse(raw ?? '') as Partial<AskLog>;
    return {
      asked: Array.isArray(v.asked) ? v.asked.filter((e): e is AskEntry => typeof e === 'string') : [],
      restUntil: typeof v.restUntil === 'number' ? v.restUntil : 0,
    };
  } catch {
    return EMPTY_LOG;
  }
}
