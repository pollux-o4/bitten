// host와의 연결: 상태 확인, SSE 구독(JOB-002), 끊겼을 때의 적응형 폴링, host 전환.
import { JobDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';
import { api } from '../api';
import { setActiveHostId } from '../hosts';
import { loadLibrary } from './library';
import { active, currentEpoch, land, resetHostState, sameEpoch, state } from './state';

const POLL_ACTIVE_MS = 700;
const POLL_IDLE_MS = 4000;
const POLL_OFFLINE_MAX_MS = 30_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let es: EventSource | undefined;
let live = false; // SSE 연결 중이면 작업 폴링을 쉰다.
let offlineStreak = 0; // 오프라인 연속 실패 횟수(지수 백오프용).
/** 지금 세대의 새로고침. 다른 세대의 것은 합치지 않는다. */
let inflight: { epoch: number; done: Promise<void> } | undefined;

/** 새 작업 목록을 반영하고, 끝난 작업이 생기면 결과 목록을 다시 받는다. */
function applyJobs(jobs: JobDto[]) {
  const was = new Map(state.jobs.map((j) => [j.id, j.status]));
  state.jobs = jobs;
  if (jobs.some((j) => j.status === 'done' && was.has(j.id) && was.get(j.id) !== 'done'))
    void land(api.assets(), (assets) => {
      state.assets = assets;
    }).catch(() => undefined); // 다음 폴링이 다시 받는다
}

function unlisten() {
  es?.close();
  es = undefined;
  live = false;
}

function listen() {
  if (typeof EventSource === 'undefined' || es || state.offline) return;
  const source = new EventSource(api.eventsUrl());
  es = source;
  source.onopen = () => {
    live = true;
  };
  source.onerror = () => {
    live = false; // 끊기면 폴링으로 전환. 오프라인이면 refresh에서 닫는다.
    loop();
  };
  source.addEventListener('jobs', (e) => {
    const parsed = v.safeParse(v.array(JobDto), JSON.parse((e as MessageEvent<string>).data));
    if (parsed.success) applyJobs(parsed.output);
  });
}

/**
 * 연결 상태(Liveness)의 단일 원본은 api.health()뿐이다.
 * 하위 리소스(jobs·assets·models·workflows)의 부분 실패(404 등)로 앱 전체를 오프라인 오진하지 않는다.
 */
async function syncOnce() {
  const fresh = sameEpoch();
  try {
    const health = await api.health();
    if (!fresh()) return;
    state.health = health;
    state.offline = false;
    state.offlineReason = '';
    state.loaded = true;
    offlineStreak = 0;
  } catch (e) {
    if (!fresh()) return;
    state.offline = true;
    state.offlineReason =
      e instanceof DOMException && e.name === 'TimeoutError'
        ? t('settings.host.timeout')
        : t('settings.host.noResponse');
    offlineStreak = Math.min(offlineStreak + 1, 5);
    unlisten();
    return;
  }

  listen();

  const [jobsRes, assetsRes] = await Promise.allSettled([live ? Promise.resolve(null) : api.jobs(), api.assets()]);
  if (!fresh()) return;
  if (jobsRes.status === 'fulfilled' && jobsRes.value) applyJobs(jobsRes.value);
  if (assetsRes.status === 'fulfilled') state.assets = assetsRes.value;

  if (!state.models.length) {
    try {
      await land(api.models(), (models) => {
        state.models = models;
      });
      if (!fresh()) return;
    } catch {
      // 모델 목록은 선택적 초기화; 실패해도 연결 상태를 깨지 않는다.
    }
  }
  if (!state.workflows.length && !state.customs.length) {
    try {
      await loadLibrary();
    } catch {
      // 워크플로/커스텀 조회 실패는 해당 화면에서 처리한다.
    }
  }
}

/** Single-flight: 같은 세대 안에서는 동시에 여러 번 호출돼도 하나의 요청만 보낸다. */
export function refresh(): Promise<void> {
  const epoch = currentEpoch();
  if (inflight?.epoch === epoch) return inflight.done;
  const mine = {
    epoch,
    done: syncOnce().finally(() => {
      if (inflight === mine) inflight = undefined;
    }),
  };
  inflight = mine;
  return mine.done;
}

function nextDelay(): number {
  if (state.offline) return Math.min(POLL_IDLE_MS * 2 ** Math.max(0, offlineStreak - 1), POLL_OFFLINE_MAX_MS);
  return active.value.length && !live ? POLL_ACTIVE_MS : POLL_IDLE_MS;
}

export function loop() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!document.hidden) await refresh();
    loop();
  }, nextDelay());
}

export async function start() {
  await refresh();
  loop();
}

export async function selectHost(id: string) {
  setActiveHostId(id);
  unlisten();
  resetHostState();
  offlineStreak = 0;
  await refresh();
}
