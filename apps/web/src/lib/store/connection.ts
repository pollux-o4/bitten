// JOB-002
import { JobDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';
import { api } from '../api';
import { recordHost } from '../host-book';
import { loadLibrary } from './library';
import { active, currentEpoch, land, latestWins, sameEpoch, state } from './state';

const POLL_ACTIVE_MS = 700;
const POLL_IDLE_MS = 4000;
const POLL_OFFLINE_MAX_MS = 30_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let es: EventSource | undefined;
let live = false;
let offlineStreak = 0;
let started = false;
let inflight: { epoch: number; done: Promise<void> } | undefined;
export const libraryOrder = latestWins();

/** 지금 출발한 목록만 반영한다. 낙관적 변경 뒤 확정은 이것으로 받는다. */
export function reloadAssets(): Promise<void> {
  const latest = libraryOrder.take();
  return land(api.assets(), (assets) => {
    if (latest()) state.assets = assets;
  }).then(() => undefined);
}

function applyJobs(jobs: JobDto[]) {
  const was = new Map(state.jobs.map((j) => [j.id, j.status]));
  state.jobs = jobs;
  if (jobs.some((j) => j.status === 'done' && was.has(j.id) && was.get(j.id) !== 'done'))
    void reloadAssets().catch(() => undefined); // 다음 폴링이 다시 받는다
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
    live = false;
    loop();
  };
  source.addEventListener('jobs', (e) => {
    const parsed = v.safeParse(v.array(JobDto), JSON.parse((e as MessageEvent<string>).data));
    if (parsed.success) applyJobs(parsed.output);
  });
}

// 연결 상태(Liveness)의 단일 원본은 api.health()뿐이다(하위 리소스 부분 실패로 오프라인 오진 금지).
const offlineReason = (e: unknown) =>
  e instanceof DOMException && e.name === 'TimeoutError' ? t('settings.host.timeout') : t('settings.host.noResponse');

const recordOwnerHost = () => {
  recordHost('owner', t('host.book.myRoom'));
};

/** 연결 판정: health 하나로 온·오프라인을 정함. 오프라인이거나 늦은 응답이면 false. */
async function probeHealth(fresh: () => boolean, assetsPromise: Promise<unknown>): Promise<boolean> {
  try {
    const health = await api.health();
    if (!fresh()) return false;
    state.health = health;
    state.offline = false;
    state.offlineReason = '';
    state.loaded = true;
    offlineStreak = 0;
    recordOwnerHost();
    return true;
  } catch (e) {
    void assetsPromise.catch(() => undefined);
    if (!fresh()) return false;
    state.offline = true;
    state.offlineReason = offlineReason(e);
    offlineStreak = Math.min(offlineStreak + 1, 5);
    unlisten();
    return false;
  }
}

async function syncOnce() {
  const fresh = sameEpoch();
  const initial = !state.loaded;
  const latest = libraryOrder.take();
  const assetsPromise = api.assets();
  if (!(await probeHealth(fresh, assetsPromise))) return;

  listen();

  // 첫 진입 시에는 SSE가 작업 목록을 전달하므로 대용량 /api/jobs 선제 호출을 건너뛴다.
  const skipJobs = initial || (live && !active.value.length);
  const [jobsRes, assetsRes] = await Promise.allSettled([skipJobs ? Promise.resolve(null) : api.jobs(), assetsPromise]);
  if (!fresh()) return;
  if (jobsRes.status === 'fulfilled' && jobsRes.value) applyJobs(jobsRes.value);
  if (assetsRes.status === 'fulfilled' && latest()) state.assets = assetsRes.value;

  // 워크플로/커스텀 조회 실패는 해당 화면에서 처리한다.
  if (!state.workflows.length && !state.customs.length) await loadLibrary().catch(() => undefined);
}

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

let networkAttached = false;

function onWindowOffline() {
  state.offline = true;
  state.offlineReason = t('settings.host.noResponse');
  unlisten();
}

function onWindowOnline() {
  offlineStreak = 0;
  void refresh().then(() => loop());
}

function attachNetworkListeners() {
  if (networkAttached || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('offline', onWindowOffline);
  window.addEventListener('online', onWindowOnline);
  networkAttached = true;
}

export function stopNetworkListeners() {
  started = false;
  if (!networkAttached || typeof window === 'undefined' || typeof window.removeEventListener !== 'function') return;
  window.removeEventListener('offline', onWindowOffline);
  window.removeEventListener('online', onWindowOnline);
  networkAttached = false;
  clearTimeout(timer);
  unlisten();
}

export async function start() {
  if (started) return;
  started = true;
  attachNetworkListeners();
  await refresh();
  loop();
}
