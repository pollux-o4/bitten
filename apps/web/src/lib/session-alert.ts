// HOST-006: 시간이 정해진 자원(호스트 세션·Colab 일꾼)의 끝 알림. 남은 시간 판정은 contracts sessionLeft 하나.
import { type EngineDto, type HostSessionDto, type SessionPhase, sessionLeft } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { gpuTime } from './format';

export interface SessionAlert {
  readonly who: 'host' | 'worker';
  readonly phase: Exclude<SessionPhase, 'ok'>;
  readonly minutes: number;
}

interface Timed {
  readonly session?: HostSessionDto | undefined;
  readonly engines: readonly EngineDto[];
}

/** 상단 알림은 한 줄: 가장 먼저 끝나는 자원 하나만, 15분 넘게 남았으면 없음. */
export function sessionAlert({ session, engines }: Timed, now: number): SessionAlert | undefined {
  let first: { who: SessionAlert['who']; endsAt: number } | undefined = session && {
    who: 'host',
    endsAt: session.endsAt,
  };
  for (const e of engines) {
    if (e.role !== 'worker' || e.endsAt === undefined) continue;
    if (!first || e.endsAt < first.endsAt) first = { who: 'worker', endsAt: e.endsAt };
  }
  if (!first) return undefined;
  const left = sessionLeft(first.endsAt, now);
  return left.phase === 'ok' ? undefined : { who: first.who, phase: left.phase, minutes: left.minutes };
}

const ALERT_KEY = {
  host: { ending: 'app.session.ending', ended: 'app.session.ended' },
  worker: { ending: 'app.session.workerEnding', ended: 'app.session.workerEnded' },
} as const;

export const sessionAlertText = (a: SessionAlert) => t(ALERT_KEY[a.who][a.phase], { minutes: a.minutes });

/** 자원 화면 일꾼 사실 줄의 세션 끝 항목. 끝이 없는 엔진은 undefined. */
export function workerSessionFact(e: EngineDto, now: number): { text: string; phase: SessionPhase } | undefined {
  if (e.role !== 'worker' || e.endsAt === undefined) return undefined;
  const left = sessionLeft(e.endsAt, now);
  return {
    phase: left.phase,
    text:
      left.phase === 'ended'
        ? t('settings.resource.workerEnded')
        : t('settings.resource.workerLeft', { left: gpuTime(left.minutes * 60) }),
  };
}
